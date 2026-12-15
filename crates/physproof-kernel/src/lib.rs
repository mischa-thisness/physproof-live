//! Lazy-loaded in-browser Lean 4 independent kernel verifier wrapping upstream `nanoda_lib`.
//!
//! Exports a minimal zero-glue C ABI (`alloc`, `dealloc`, `verify_ndjson`) intended to run inside
//! a dedicated Web Worker so the 240Hz OLED UI never drops a frame while verifying real
//! `lean4export` v3.1.0 NDJSON proof closures on the visitor's CPU.

use nanoda_lib::env::{Declar, EnvLimit};
use nanoda_lib::expr::Expr;
use nanoda_lib::parser::parse_export_file;
use nanoda_lib::util::{Config, ExportFile, ExprPtr, NamePtr, TcCtx};
use serde::Serialize;
use std::collections::HashSet;
use std::io::Cursor;
use std::slice;

#[cfg(target_arch = "wasm32")]
#[link(wasm_import_module = "env")]
extern "C" {
    fn on_progress(checked: u32, total: u32);
}

#[inline]
fn report_progress(checked: u32, total: u32) {
    #[cfg(target_arch = "wasm32")]
    unsafe {
        on_progress(checked, total);
    }
    #[cfg(not(target_arch = "wasm32"))]
    let _ = (checked, total);
}

#[derive(Debug, Serialize)]
struct VerifyReport {
    ok: bool,
    engine: &'static str,
    lean_version: String,
    exporter: String,
    format_version: String,
    decls_checked: usize,
    theorems: usize,
    definitions: usize,
    inductives: usize,
    constructors: usize,
    recursors: usize,
    quots: usize,
    opaques: usize,
    axioms: Vec<String>,
    standard_axioms_only: bool,
    zero_axioms: bool,
    name_nodes: usize,
    level_nodes: usize,
    expr_nodes: usize,
    target_name: String,
    target_found: bool,
    target_type: String,
    target_is_proof: bool,
    target_whnf_steps: usize,
    target_ast_nodes: usize,
    target_cone_decls: usize,
    target_cone_axioms: Vec<String>,
    target_cone_quots: usize,
    target_cone_opaques: usize,
    target_cone_missing: usize,
    skipped_decls: usize,
    error: Option<String>,
}

#[no_mangle]
pub extern "C" fn alloc(size: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(size.max(1));
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, size: usize) {
    if !ptr.is_null() {
        let _ = Vec::from_raw_parts(ptr, 0, size.max(1));
    }
}

fn count_expr_dag<'t>(ctx: &TcCtx<'t, '_>, root: ExprPtr<'t>, limit: usize) -> usize {
    let mut stack = vec![root];
    let mut seen: HashSet<ExprPtr<'t>> = HashSet::new();
    while let Some(e) = stack.pop() {
        if seen.len() >= limit || !seen.insert(e) {
            continue;
        }
        match ctx.read_expr(e) {
            Expr::App { fun, arg, .. } => {
                stack.push(fun);
                stack.push(arg);
            }
            Expr::Lambda { binder_type, body, .. } | Expr::Pi { binder_type, body, .. } => {
                stack.push(binder_type);
                stack.push(body);
            }
            Expr::Let { binder_type, val, body, .. } => {
                stack.push(binder_type);
                stack.push(val);
                stack.push(body);
            }
            Expr::Proj { structure, .. } => stack.push(structure),
            Expr::Sort { .. }
            | Expr::Var { .. }
            | Expr::Const { .. }
            | Expr::NatLit { .. }
            | Expr::StringLit { .. }
            | Expr::Local { .. } => {}
        }
    }
    seen.len()
}

fn parse_meta_header(raw: &[u8]) -> (String, String, String, usize, usize, usize) {
    let mut lean_ver = String::new();
    let mut exporter = String::new();
    let mut fmt_ver = String::new();
    let mut name_nodes = 0usize;
    let mut level_nodes = 0usize;
    let mut expr_nodes = 0usize;

    for (idx, line) in raw.split(|&b| b == b'\n').enumerate() {
        if line.is_empty() {
            continue;
        }
        if idx == 0 {
            if let Ok(v) = serde_json::from_slice::<serde_json::Value>(line) {
                if let Some(m) = v.get("meta") {
                    lean_ver = m
                        .get("lean")
                        .and_then(|x| x.get("version"))
                        .and_then(|x| x.as_str())
                        .unwrap_or("")
                        .to_string();
                    let en = m
                        .get("exporter")
                        .and_then(|x| x.get("name"))
                        .and_then(|x| x.as_str())
                        .unwrap_or("lean4export");
                    let ev = m
                        .get("exporter")
                        .and_then(|x| x.get("version"))
                        .and_then(|x| x.as_str())
                        .unwrap_or("");
                    exporter = if ev.is_empty() { en.to_string() } else { format!("{en} {ev}") };
                    fmt_ver = m
                        .get("format")
                        .and_then(|x| x.get("version"))
                        .and_then(|x| x.as_str())
                        .unwrap_or("")
                        .to_string();
                }
            }
        } else if line.starts_with(b"{\"in\":") {
            name_nodes += 1;
        } else if line.starts_with(b"{\"il\":") {
            level_nodes += 1;
        } else if line.starts_with(b"{\"ie\":") {
            expr_nodes += 1;
        }
    }
    (lean_ver, exporter, fmt_ver, name_nodes, level_nodes, expr_nodes)
}

fn collect_expr_consts<'t, 'p: 't>(
    ctx: &TcCtx<'t, 'p>,
    root: ExprPtr<'t>,
    nat_ptr: Option<NamePtr<'t>>,
    string_ptr: Option<NamePtr<'t>>,
    seen_exprs: &mut HashSet<ExprPtr<'t>>,
    decl_stack: &mut Vec<NamePtr<'t>>,
) {
    let mut expr_stack = vec![root];
    while let Some(e) = expr_stack.pop() {
        if !seen_exprs.insert(e) {
            continue;
        }
        match ctx.read_expr(e) {
            Expr::Const { name, .. } => {
                decl_stack.push(name);
            }
            Expr::App { fun, arg, .. } => {
                expr_stack.push(fun);
                expr_stack.push(arg);
            }
            Expr::Lambda { binder_type, body, .. } | Expr::Pi { binder_type, body, .. } => {
                expr_stack.push(binder_type);
                expr_stack.push(body);
            }
            Expr::Let { binder_type, val, body, .. } => {
                expr_stack.push(binder_type);
                expr_stack.push(val);
                expr_stack.push(body);
            }
            Expr::Proj { ty_name, structure, .. } => {
                decl_stack.push(ty_name);
                expr_stack.push(structure);
            }
            Expr::Local { binder_type, .. } => {
                expr_stack.push(binder_type);
            }
            Expr::NatLit { .. } => {
                if let Some(n) = nat_ptr {
                    decl_stack.push(n);
                }
            }
            Expr::StringLit { .. } => {
                if let Some(s) = string_ptr {
                    decl_stack.push(s);
                }
            }
            Expr::Sort { .. } | Expr::Var { .. } => {}
        }
    }
}

#[derive(Default)]
struct TargetConeStats {
    decls: usize,
    axioms: Vec<String>,
    quots: usize,
    opaques: usize,
    missing: usize,
}

fn is_pure_cic0_zero_axioms(
    ok: bool,
    target_found: bool,
    target_is_proof: bool,
    cone: &TargetConeStats,
    skipped_decls: usize,
) -> bool {
    ok
        && target_found
        && target_is_proof
        && cone.axioms.is_empty()
        && cone.quots == 0
        && cone.opaques == 0
        && cone.missing == 0
        && skipped_decls == 0
}

fn compute_target_cone<'p>(
    export_file: &ExportFile<'p>,
    target_root: NamePtr<'p>,
    nat_ptr: Option<NamePtr<'p>>,
    string_ptr: Option<NamePtr<'p>>,
) -> TargetConeStats {
    export_file.with_ctx(|ctx| {
        let mut visited_decls: HashSet<NamePtr<'_>> = HashSet::new();
        let mut missing_decls: HashSet<NamePtr<'_>> = HashSet::new();
        let mut seen_exprs: HashSet<ExprPtr<'_>> = HashSet::new();
        let mut decl_stack: Vec<NamePtr<'_>> = vec![target_root];
        let mut cone_axioms: Vec<String> = Vec::new();
        let mut cone_quots = 0usize;
        let mut cone_opaques = 0usize;

        while let Some(decl_name) = decl_stack.pop() {
            let Some(declar) = export_file.declars.get(&decl_name) else {
                missing_decls.insert(decl_name);
                continue;
            };
            if !visited_decls.insert(decl_name) {
                continue;
            }
            match declar {
                Declar::Theorem { info, val } | Declar::Definition { info, val, .. } => {
                    collect_expr_consts(ctx, info.ty, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                    collect_expr_consts(ctx, *val, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                }
                Declar::Opaque { info, val } => {
                    cone_opaques += 1;
                    collect_expr_consts(ctx, info.ty, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                    collect_expr_consts(ctx, *val, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                }
                Declar::Axiom { info } => {
                    cone_axioms.push(format!("{:?}", ctx.debug_print(info.name)));
                    collect_expr_consts(ctx, info.ty, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                }
                Declar::Quot { info } => {
                    cone_quots += 1;
                    collect_expr_consts(ctx, info.ty, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                }
                Declar::Inductive(..) => {
                    collect_expr_consts(ctx, declar.info().ty, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                    if let Some(&(start, size)) = export_file.mutual_block_sizes.get(&decl_name) {
                        for idx in start..start.saturating_add(size) {
                            if let Some((&member_name, _)) = export_file.declars.get_index(idx) {
                                decl_stack.push(member_name);
                            }
                        }
                    }
                    if let Some(recs) = export_file.ind_name_to_recursor_names.get(&decl_name) {
                        for &rec_name in recs.iter() {
                            decl_stack.push(rec_name);
                        }
                    }
                }
                Declar::Constructor(ctor) => {
                    collect_expr_consts(ctx, ctor.info.ty, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                    decl_stack.push(ctor.inductive_name);
                }
                Declar::Recursor(rec) => {
                    collect_expr_consts(ctx, rec.info.ty, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                    for &ind_name in rec.all_inductives.iter() {
                        decl_stack.push(ind_name);
                    }
                    for rule in rec.rec_rules.iter() {
                        decl_stack.push(rule.ctor_name);
                        collect_expr_consts(ctx, rule.val, nat_ptr, string_ptr, &mut seen_exprs, &mut decl_stack);
                    }
                }
            }
        }

        cone_axioms.sort();
        cone_axioms.dedup();
        TargetConeStats {
            decls: visited_decls.len(),
            axioms: cone_axioms,
            quots: cone_quots,
            opaques: cone_opaques,
            missing: missing_decls.len(),
        }
    })
}

fn verify_impl(ndjson: &[u8], target: &str) -> VerifyReport {
    let (lean_version, exporter, format_version, name_nodes, level_nodes, expr_nodes) =
        parse_meta_header(ndjson);

    let cfg: Config = serde_json::from_str(
        r#"{
            "use_stdin": true,
            "unpermitted_axiom_hard_error": false,
            "unsafe_permit_all_axioms": true,
            "num_threads": 1,
            "nat_extension": true,
            "string_extension": true,
            "print_axioms": false,
            "print_success_message": false
        }"#,
    )
    .expect("static nanoda config must deserialize");

    let parsed = parse_export_file(Cursor::new(ndjson), cfg);
    let (export_file, skipped) = match parsed {
        Ok(x) => x,
        Err(e) => {
            return VerifyReport {
                ok: false,
                engine: "nanoda_lib 0.4.33 (wasm32)",
                lean_version,
                exporter,
                format_version,
                decls_checked: 0,
                theorems: 0,
                definitions: 0,
                inductives: 0,
                constructors: 0,
                recursors: 0,
                quots: 0,
                opaques: 0,
                axioms: vec![],
                standard_axioms_only: false,
                zero_axioms: false,
                name_nodes,
                level_nodes,
                expr_nodes,
                target_name: target.to_string(),
                target_found: false,
                target_type: String::new(),
                target_is_proof: false,
                target_whnf_steps: 0,
                target_ast_nodes: 0,
                target_cone_decls: 0,
                target_cone_axioms: vec![],
                target_cone_quots: 0,
                target_cone_opaques: 0,
                target_cone_missing: 0,
                skipped_decls: 0,
                error: Some(format!("parse_export_file failed: {e}")),
            };
        }
    };

    let skipped_decls = skipped.len();
    let total = export_file.declars.len();
    let mut theorems = 0usize;
    let mut definitions = 0usize;
    let mut inductives = 0usize;
    let mut constructors = 0usize;
    let mut recursors = 0usize;
    let mut quots = 0usize;
    let mut opaques = 0usize;
    let mut axioms: Vec<String> = Vec::new();

    let mut target_found = false;
    let mut target_collision = false;
    let mut target_type = String::new();
    let mut target_is_proof = false;
    let mut target_whnf_steps = 0usize;
    let mut target_ast_nodes = 0usize;
    let mut target_name_ptr = None;
    let mut nat_name_ptr = None;
    let mut string_name_ptr = None;

    for (idx, (name_ptr, declar)) in export_file.declars.iter().enumerate() {
        export_file.check_declar(declar);
        if (idx & 31) == 0 || idx + 1 == total {
            report_progress((idx + 1) as u32, total as u32);
        }
        let d_name = export_file.with_ctx(|ctx| format!("{:?}", ctx.debug_print(declar.info().name)));
        if d_name == "Nat" {
            nat_name_ptr = Some(*name_ptr);
        } else if d_name == "String" {
            string_name_ptr = Some(*name_ptr);
        }
        let is_target = !target.is_empty() && d_name == target;
        if is_target {
            target_is_proof = false;
            target_whnf_steps = 0;
            if target_found {
                target_collision = true;
                target_name_ptr = None;
            } else {
                target_found = true;
                target_name_ptr = Some(*name_ptr);
                target_type = export_file.with_pp(|pp| pp.pp_expr(declar.info().ty));
            }
        }
        match declar {
            Declar::Axiom { .. } => {
                axioms.push(d_name.clone());
                if is_target {
                    target_is_proof = false;
                }
            }
            Declar::Theorem { val, .. } => {
                theorems += 1;
                if is_target && !target_collision {
                    target_ast_nodes = export_file.with_ctx(|ctx| count_expr_dag(ctx, *val, 100_000));
                    let (is_p, whnf_changed) = export_file.with_tc(EnvLimit::ByName(declar.info().name), |tc| {
                        let (p, _) = tc.is_proof(*val);
                        let w_ty = tc.whnf(declar.info().ty);
                        (p, usize::from(w_ty != declar.info().ty))
                    });
                    target_is_proof = is_p;
                    target_whnf_steps = whnf_changed;
                } else if is_target {
                    target_is_proof = false;
                }
            }
            Declar::Definition { val, .. } => {
                definitions += 1;
                if is_target {
                    target_is_proof = false;
                    if !target_collision {
                        target_ast_nodes = export_file.with_ctx(|ctx| count_expr_dag(ctx, *val, 100_000));
                    }
                }
            }
            Declar::Inductive(..) => {
                inductives += 1;
                if is_target {
                    target_is_proof = false;
                }
            }
            Declar::Constructor(..) => {
                constructors += 1;
                if is_target {
                    target_is_proof = false;
                }
            }
            Declar::Recursor(..) => {
                recursors += 1;
                if is_target {
                    target_is_proof = false;
                }
            }
            Declar::Quot { .. } => {
                quots += 1;
                if is_target {
                    target_is_proof = false;
                }
            }
            Declar::Opaque { val, .. } => {
                opaques += 1;
                if is_target {
                    target_is_proof = false;
                    if !target_collision {
                        target_ast_nodes = export_file.with_ctx(|ctx| count_expr_dag(ctx, *val, 100_000));
                    }
                }
            }
        }
    }

    axioms.sort();
    axioms.dedup();

    let (ok, error) = if target_collision {
        (false, Some(format!("ambiguous target name collision: {target}")))
    } else {
        (true, None)
    };

    let standard_axioms_only = ok
        && axioms
            .iter()
            .all(|a| matches!(a.as_str(), "propext" | "Classical.choice" | "Quot.sound"));

    let cone = match (ok, target_name_ptr) {
        (true, Some(root)) => compute_target_cone(&export_file, root, nat_name_ptr, string_name_ptr),
        _ => TargetConeStats::default(),
    };

    let zero_axioms = is_pure_cic0_zero_axioms(ok, target_found, target_is_proof, &cone, skipped_decls);

    VerifyReport {
        ok,
        engine: "nanoda_lib 0.4.33 (wasm32)",
        lean_version,
        exporter,
        format_version,
        decls_checked: total,
        theorems,
        definitions,
        inductives,
        constructors,
        recursors,
        quots,
        opaques,
        axioms,
        standard_axioms_only,
        zero_axioms,
        name_nodes,
        level_nodes,
        expr_nodes,
        target_name: target.to_string(),
        target_found,
        target_type,
        target_is_proof,
        target_whnf_steps,
        target_ast_nodes,
        target_cone_decls: cone.decls,
        target_cone_axioms: cone.axioms,
        target_cone_quots: cone.quots,
        target_cone_opaques: cone.opaques,
        target_cone_missing: cone.missing,
        skipped_decls,
        error,
    }
}

/// Verifies an exported Lean 4 NDJSON buffer and returns packed `(ptr << 32) | len` of UTF-8 JSON.
#[no_mangle]
pub unsafe extern "C" fn verify_ndjson(
    ndjson_ptr: *const u8,
    ndjson_len: usize,
    target_ptr: *const u8,
    target_len: usize,
) -> u64 {
    let ndjson = if ndjson_ptr.is_null() || ndjson_len == 0 {
        &[]
    } else {
        slice::from_raw_parts(ndjson_ptr, ndjson_len)
    };
    let target = if target_ptr.is_null() || target_len == 0 {
        ""
    } else {
        std::str::from_utf8(slice::from_raw_parts(target_ptr, target_len)).unwrap_or("")
    };

    let report = verify_impl(ndjson, target);
    let json = serde_json::to_vec(&report).unwrap_or_else(|_| b"{\"ok\":false,\"error\":\"json_serialize\"}".to_vec());
    let len = json.len() as u64;
    let ptr = alloc(json.len());
    std::ptr::copy_nonoverlapping(json.as_ptr(), ptr, json.len());
    ((ptr as u32 as u64) << 32) | len
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};
    use std::cell::RefCell;
    use std::collections::HashMap;

    struct BuilderState {
        lines: Vec<String>,
        next_in: u32,
        next_il: u32,
        next_ie: u32,
        expr_cache: HashMap<String, u32>,
    }

    struct NdjsonBuilder {
        st: RefCell<BuilderState>,
    }

    impl NdjsonBuilder {
        fn new() -> Self {
            let b = Self {
                st: RefCell::new(BuilderState {
                    lines: Vec::new(),
                    next_in: 1,
                    next_il: 1,
                    next_ie: 0,
                    expr_cache: HashMap::new(),
                }),
            };
            b.push(json!({
                "meta": {
                    "exporter": { "name": "lean4export", "version": "3.1.0" },
                    "format": { "version": "3.1.0" },
                    "lean": { "githash": "test", "version": "4.36.0" }
                }
            }));
            b
        }

        fn push(&self, v: Value) {
            self.st.borrow_mut().lines.push(v.to_string());
        }

        fn name_str(&self, pre: u32, s: &str) -> u32 {
            let mut st = self.st.borrow_mut();
            let id = st.next_in;
            st.next_in += 1;
            st.lines.push(json!({ "in": id, "str": { "pre": pre, "str": s } }).to_string());
            id
        }

        fn name_num(&self, pre: u32, i: u32) -> u32 {
            let mut st = self.st.borrow_mut();
            let id = st.next_in;
            st.next_in += 1;
            st.lines.push(json!({ "in": id, "num": { "pre": pre, "i": i } }).to_string());
            id
        }

        fn name_path(&self, parts: &[&str]) -> u32 {
            let mut pre = 0;
            for p in parts {
                pre = self.name_str(pre, p);
            }
            pre
        }

        fn level_succ(&self, l: u32) -> u32 {
            let mut st = self.st.borrow_mut();
            let id = st.next_il;
            st.next_il += 1;
            st.lines.push(json!({ "il": id, "succ": l }).to_string());
            id
        }

        fn level_param(&self, name: u32) -> u32 {
            let mut st = self.st.borrow_mut();
            let id = st.next_il;
            st.next_il += 1;
            st.lines.push(json!({ "il": id, "param": name }).to_string());
            id
        }

        fn expr(&self, mut obj: serde_json::Map<String, Value>) -> u32 {
            let key = Value::Object(obj.clone()).to_string();
            let mut st = self.st.borrow_mut();
            if let Some(&id) = st.expr_cache.get(&key) {
                return id;
            }
            let id = st.next_ie;
            st.next_ie += 1;
            obj.insert("ie".to_string(), json!(id));
            st.lines.push(Value::Object(obj).to_string());
            st.expr_cache.insert(key, id);
            id
        }

        fn sort(&self, l: u32) -> u32 {
            let mut m = serde_json::Map::new();
            m.insert("sort".to_string(), json!(l));
            self.expr(m)
        }

        fn bvar(&self, i: u16) -> u32 {
            let mut m = serde_json::Map::new();
            m.insert("bvar".to_string(), json!(i));
            self.expr(m)
        }

        fn cnst(&self, name: u32, us: &[u32]) -> u32 {
            let mut m = serde_json::Map::new();
            m.insert("const".to_string(), json!({ "name": name, "us": us }));
            self.expr(m)
        }

        fn app(&self, f: u32, a: u32) -> u32 {
            let mut m = serde_json::Map::new();
            m.insert("app".to_string(), json!({ "fn": f, "arg": a }));
            self.expr(m)
        }

        fn pi(&self, name: u32, ty: u32, body: u32, info: &str) -> u32 {
            let mut m = serde_json::Map::new();
            m.insert(
                "forallE".to_string(),
                json!({ "name": name, "type": ty, "body": body, "binderInfo": info }),
            );
            self.expr(m)
        }

        fn lam(&self, name: u32, ty: u32, body: u32, info: &str) -> u32 {
            let mut m = serde_json::Map::new();
            m.insert(
                "lam".to_string(),
                json!({ "name": name, "type": ty, "body": body, "binderInfo": info }),
            );
            self.expr(m)
        }

        fn build(self) -> Vec<u8> {
            self.st.into_inner().lines.join("\n").into_bytes()
        }
    }

    #[test]
    fn corrupt_ndjson_parse_error_sets_fail_closed_flags() {
        let report = verify_impl(b"{\"not_valid_export\": 123\n", "id_prop");
        assert!(!report.ok);
        assert!(!report.standard_axioms_only);
        assert!(!report.zero_axioms);
        assert_eq!(report.target_cone_decls, 0);
        assert!(report.target_cone_axioms.is_empty());
        assert_eq!(report.target_cone_quots, 0);
        assert_eq!(report.target_cone_opaques, 0);
        assert!(report.error.is_some());
    }

    #[test]
    fn definition_non_proof_target_is_not_zero_axioms() {
        let b = NdjsonBuilder::new();
        let n_def = b.name_str(0, "id_type");
        let n_a = b.name_str(0, "a");
        let n_x = b.name_str(0, "x");
        let l1 = b.level_succ(0);
        let sort1 = b.sort(l1);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let arrow = b.pi(n_x, b0, b1, "default");
        let ty = b.pi(n_a, sort1, arrow, "default");
        let inner_lam = b.lam(n_x, b0, b0, "default");
        let val = b.lam(n_a, sort1, inner_lam, "default");
        b.push(json!({
            "def": {
                "name": n_def,
                "levelParams": [],
                "type": ty,
                "value": val,
                "hints": { "regular": 1 },
                "safety": "safe"
            }
        }));

        let report = verify_impl(&b.build(), "id_type");
        assert!(report.ok);
        assert!(report.target_found);
        assert!(!report.target_is_proof);
        assert!(!report.zero_axioms);
        assert_eq!(report.target_cone_decls, 1);
        assert!(report.target_cone_axioms.is_empty());
        assert_eq!(report.target_cone_quots, 0);
        assert_eq!(report.target_cone_opaques, 0);
    }

    #[test]
    fn quot_lift_cone_with_zero_axioms_is_not_pure_cic0() {
        let b = NdjsonBuilder::new();
        let n_u = b.name_str(0, "u");
        let n_v = b.name_str(0, "v");
        let n_eq = b.name_str(0, "Eq");
        let n_eq_refl = b.name_str(n_eq, "refl");
        let n_eq_rec = b.name_str(n_eq, "rec");
        let n_quot = b.name_str(0, "Quot");
        let n_quot_mk = b.name_str(n_quot, "mk");
        let n_quot_lift = b.name_str(n_quot, "lift");
        let n_thm = b.name_str(0, "quot_lift_const");
        let n_alpha = b.name_str(0, "α");
        let n_a = b.name_str(0, "a");
        let n_b = b.name_str(0, "b");
        let n_r = b.name_str(0, "r");
        let n_f = b.name_str(0, "f");
        let n_h = b.name_str(0, "h");
        let n_q = b.name_str(0, "q");
        let n_mot = b.name_str(0, "motive");
        let n_c = b.name_str(0, "c");
        let n_beta = b.name_str(0, "β");

        let lu = b.level_param(n_u);
        let lv = b.level_param(n_v);

        let sort0 = b.sort(0);
        let sort_u = b.sort(lu);
        let sort_v = b.sort(lv);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let b2 = b.bvar(2);
        let b3 = b.bvar(3);
        let b4 = b.bvar(4);
        let b6 = b.bvar(6);

        // Eq.{u} : {α : Sort u} → α → α → Prop
        let c_eq_u = b.cnst(n_eq, &[lu]);
        let c_eq_refl_u = b.cnst(n_eq_refl, &[lu]);
        let eq_ty_1 = b.pi(n_b, b1, sort0, "default");
        let eq_ty_2 = b.pi(n_a, b0, eq_ty_1, "default");
        let eq_ty = b.pi(n_alpha, sort_u, eq_ty_2, "implicit");

        // Eq.refl.{u} : {α : Sort u} → (a : α) → Eq α a a
        let eq_app_aa = b.app(b.app(b.app(c_eq_u, b1), b0), b0);
        let eq_refl_ty_1 = b.pi(n_a, b0, eq_app_aa, "default");
        let eq_refl_ty = b.pi(n_alpha, sort_u, eq_refl_ty_1, "implicit");

        // Eq.rec.{v, u}
        let eq_u_210 = b.app(b.app(b.app(c_eq_u, b2), b1), b0);
        let eq_mot_inner = b.pi(n_h, eq_u_210, sort_v, "default");
        let eq_mot_ty = b.pi(n_b, b1, eq_mot_inner, "default");
        let eq_refl_21 = b.app(b.app(c_eq_refl_u, b2), b1);
        let eq_minor_ty = b.app(b.app(b0, b1), eq_refl_21);
        let eq_u_430 = b.app(b.app(b.app(c_eq_u, b4), b3), b0);
        let eq_ret = b.app(b.app(b3, b1), b0);
        let eq_rec_5 = b.pi(n_h, eq_u_430, eq_ret, "default");
        let eq_rec_4 = b.pi(n_b, b3, eq_rec_5, "default");
        let eq_rec_3 = b.pi(n_c, eq_minor_ty, eq_rec_4, "default");
        let eq_rec_2 = b.pi(n_mot, eq_mot_ty, eq_rec_3, "default");
        let eq_rec_1 = b.pi(n_a, b0, eq_rec_2, "default");
        let eq_rec_ty = b.pi(n_alpha, sort_u, eq_rec_1, "implicit");

        let eq_rhs_3 = b.lam(n_c, eq_minor_ty, b0, "default");
        let eq_rhs_2 = b.lam(n_mot, eq_mot_ty, eq_rhs_3, "default");
        let eq_rhs_1 = b.lam(n_a, b0, eq_rhs_2, "default");
        let eq_rec_rhs = b.lam(n_alpha, sort_u, eq_rhs_1, "default");

        b.push(json!({
            "inductive": {
                "types": [{
                    "name": n_eq,
                    "levelParams": [n_u],
                    "type": eq_ty,
                    "all": [n_eq],
                    "ctors": [n_eq_refl],
                    "isRec": false,
                    "isReflexive": false,
                    "numIndices": 1,
                    "numNested": 0,
                    "numParams": 2,
                    "isUnsafe": false
                }],
                "ctors": [{
                    "name": n_eq_refl,
                    "levelParams": [n_u],
                    "type": eq_refl_ty,
                    "isUnsafe": false,
                    "cidx": 0,
                    "numParams": 2,
                    "numFields": 0,
                    "induct": n_eq
                }],
                "recs": [{
                    "name": n_eq_rec,
                    "levelParams": [n_v, n_u],
                    "type": eq_rec_ty,
                    "isUnsafe": false,
                    "numParams": 2,
                    "numIndices": 1,
                    "numMotives": 1,
                    "numMinors": 1,
                    "all": [n_eq],
                    "k": true,
                    "rules": [{ "ctor": n_eq_refl, "nfields": 0, "rhs": eq_rec_rhs }]
                }]
            }
        }));

        // Quot.{u} : {α : Sort u} → (α → α → Prop) → Sort u
        let r_ty_at_0 = b.pi(n_a, b0, b.pi(n_b, b1, sort0, "default"), "default");
        let quot_ty = b.pi(n_alpha, sort_u, b.pi(n_r, r_ty_at_0, sort_u, "default"), "implicit");
        b.push(json!({
            "quot": { "name": n_quot, "levelParams": [n_u], "type": quot_ty, "kind": "type" }
        }));

        // Quot.mk.{u} : {α : Sort u} → (r : α → α → Prop) → α → @Quot.{u} α r
        let c_quot_u = b.cnst(n_quot, &[lu]);
        let quot_ar_at_2 = b.app(b.app(c_quot_u, b2), b1);
        let quot_mk_ty = b.pi(
            n_alpha,
            sort_u,
            b.pi(n_r, r_ty_at_0, b.pi(n_a, b1, quot_ar_at_2, "default"), "default"),
            "implicit",
        );
        b.push(json!({
            "quot": { "name": n_quot_mk, "levelParams": [n_u], "type": quot_mk_ty, "kind": "ctor" }
        }));

        // Quot.lift.{u, v} : {α : Sort u} → {r : α → α → Prop} → {β : Sort v} → (f : α → β) →
        //   (∀ (a b : α), r a b → Eq.{v} β (f a) (f b)) → @Quot.{u} α r → β
        let c_eq_v = b.cnst(n_eq, &[lv]);
        let f_ty = b.pi(n_a, b2, b1, "default");
        let r_ab = b.app(b.app(b4, b1), b0);
        let f_a = b.app(b3, b2);
        let f_b = b.app(b3, b1);
        let eq_fa_fb = b.app(b.app(b.app(c_eq_v, b4), f_a), f_b);
        let h_ty = b.pi(
            n_a,
            b3,
            b.pi(n_b, b4, b.pi(n_h, r_ab, eq_fa_fb, "default"), "default"),
            "default",
        );
        let q_ty = b.app(b.app(c_quot_u, b4), b3);
        let quot_lift_ty = b.pi(
            n_alpha,
            sort_u,
            b.pi(
                n_r,
                r_ty_at_0,
                b.pi(
                    n_beta,
                    sort_v,
                    b.pi(
                        n_f,
                        f_ty,
                        b.pi(n_h, h_ty, b.pi(n_q, q_ty, b3, "default"), "default"),
                        "default",
                    ),
                    "implicit",
                ),
                "implicit",
            ),
            "implicit",
        );
        b.push(json!({
            "quot": { "name": n_quot_lift, "levelParams": [n_u, n_v], "type": quot_lift_ty, "kind": "lift" }
        }));

        // theorem quot_lift_const :
        //   ∀ (A : Prop) (r : A → A → Prop) (q : @Quot.{0} A r) (a : A),
        //     Eq.{0} A (@Quot.lift.{0, 0} A r A (fun _ => a) (fun _ _ _ => Eq.refl.{0} A a) q)
        //              (@Quot.lift.{0, 0} A r A (fun _ => a) (fun _ _ _ => Eq.refl.{0} A a) q)
        let c_quot_0 = b.cnst(n_quot, &[0]);
        let c_quot_lift_00 = b.cnst(n_quot_lift, &[0, 0]);
        let c_eq_0 = b.cnst(n_eq, &[0]);
        let c_eq_refl_0 = b.cnst(n_eq_refl, &[0]);

        let q_dom = b.app(b.app(c_quot_0, b1), b0);
        let const_f = b.lam(n_b, b3, b1, "default");
        let proof_h = b.lam(
            n_a,
            b3,
            b.lam(
                n_b,
                b4,
                b.lam(
                    n_h,
                    b.app(b.app(b4, b1), b0),
                    b.app(b.app(c_eq_refl_0, b6), b3),
                    "default",
                ),
                "default",
            ),
            "default",
        );
        let lifted = b.app(
            b.app(b.app(b.app(b.app(b.app(c_quot_lift_00, b3), b2), b3), const_f), proof_h),
            b1,
        );
        let eq_lifted = b.app(b.app(b.app(c_eq_0, b3), lifted), lifted);
        let refl_lifted = b.app(b.app(c_eq_refl_0, b3), lifted);

        let thm_ty = b.pi(
            n_alpha,
            sort0,
            b.pi(
                n_r,
                r_ty_at_0,
                b.pi(n_q, q_dom, b.pi(n_a, b2, eq_lifted, "default"), "default"),
                "default",
            ),
            "default",
        );
        let thm_val = b.lam(
            n_alpha,
            sort0,
            b.lam(
                n_r,
                r_ty_at_0,
                b.lam(n_q, q_dom, b.lam(n_a, b2, refl_lifted, "default"), "default"),
                "default",
            ),
            "default",
        );
        b.push(json!({
            "thm": { "name": n_thm, "levelParams": [], "type": thm_ty, "value": thm_val }
        }));

        let report = verify_impl(&b.build(), "quot_lift_const");
        assert!(report.ok);
        assert!(report.target_found);
        assert!(report.target_is_proof);
        assert!(report.axioms.is_empty());
        assert!(report.target_cone_axioms.is_empty());
        assert!(report.target_cone_quots >= 2, "expected Quot + Quot.lift in cone, got {}", report.target_cone_quots);
        assert_eq!(report.target_cone_opaques, 0);
        assert!(!report.zero_axioms);
    }

    #[test]
    fn opaque_cone_with_zero_axioms_is_not_pure_cic0() {
        let b = NdjsonBuilder::new();
        let n_opq = b.name_path(&["String", "Internal", "append"]);
        let n_thm = b.name_str(0, "use_opaque");
        let n_p = b.name_str(0, "p");
        let n_h = b.name_str(0, "h");
        let sort0 = b.sort(0);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let p_imp_p = b.pi(n_h, b0, b1, "default");
        let ty = b.pi(n_p, sort0, p_imp_p, "default");
        let id_val = b.lam(n_p, sort0, b.lam(n_h, b0, b0, "default"), "default");

        b.push(json!({
            "opaque": {
                "name": n_opq,
                "levelParams": [],
                "type": ty,
                "value": id_val,
                "isUnsafe": false
            }
        }));

        let c_opq = b.cnst(n_opq, &[]);
        let call_opq = b.app(b.app(c_opq, b1), b0);
        let thm_val = b.lam(n_p, sort0, b.lam(n_h, b0, call_opq, "default"), "default");
        b.push(json!({
            "thm": { "name": n_thm, "levelParams": [], "type": ty, "value": thm_val }
        }));

        let report = verify_impl(&b.build(), "use_opaque");
        assert!(report.ok);
        assert!(report.target_found);
        assert!(report.target_is_proof);
        assert!(report.axioms.is_empty());
        assert!(report.target_cone_axioms.is_empty());
        assert_eq!(report.target_cone_quots, 0);
        assert_eq!(report.target_cone_opaques, 1);
        assert_eq!(report.target_cone_decls, 2);
        assert!(!report.zero_axioms);
    }

    #[test]
    fn propext_bearing_cone_reports_axiom_and_is_not_zero_axioms() {
        let b = NdjsonBuilder::new();
        let n_propext = b.name_str(0, "propext");
        let n_helper = b.name_str(0, "helper_def");
        let n_thm = b.name_str(0, "uses_propext");
        let n_p = b.name_str(0, "p");
        let n_h = b.name_str(0, "h");
        let sort0 = b.sort(0);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let p_imp_p = b.pi(n_h, b0, b1, "default");
        let ty = b.pi(n_p, sort0, p_imp_p, "default");

        b.push(json!({
            "axiom": {
                "name": n_propext,
                "levelParams": [],
                "type": ty,
                "isUnsafe": false
            }
        }));

        let c_propext = b.cnst(n_propext, &[]);
        b.push(json!({
            "def": {
                "name": n_helper,
                "levelParams": [],
                "type": ty,
                "value": c_propext,
                "hints": { "regular": 1 },
                "safety": "safe"
            }
        }));

        let c_helper = b.cnst(n_helper, &[]);
        let call_helper = b.app(b.app(c_helper, b1), b0);
        let thm_val = b.lam(n_p, sort0, b.lam(n_h, b0, call_helper, "default"), "default");
        b.push(json!({
            "thm": { "name": n_thm, "levelParams": [], "type": ty, "value": thm_val }
        }));

        let report = verify_impl(&b.build(), "uses_propext");
        assert!(report.ok);
        assert!(report.target_found);
        assert!(report.target_is_proof);
        assert!(report.standard_axioms_only);
        assert_eq!(report.target_cone_axioms, vec!["propext".to_string()]);
        assert_eq!(report.target_cone_decls, 3);
        assert_eq!(report.target_cone_quots, 0);
        assert_eq!(report.target_cone_opaques, 0);
        assert!(!report.zero_axioms);
    }

    #[test]
    fn pure_cic0_theorem_sets_zero_axioms_true() {
        let b = NdjsonBuilder::new();
        let n_thm = b.name_str(0, "id_prop");
        let n_p = b.name_str(0, "p");
        let n_h = b.name_str(0, "h");
        let sort0 = b.sort(0);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let p_imp_p = b.pi(n_h, b0, b1, "default");
        let ty = b.pi(n_p, sort0, p_imp_p, "default");
        let val = b.lam(n_p, sort0, b.lam(n_h, b0, b0, "default"), "default");
        b.push(json!({
            "thm": { "name": n_thm, "levelParams": [], "type": ty, "value": val }
        }));

        let report = verify_impl(&b.build(), "id_prop");
        assert!(report.ok);
        assert!(report.target_found);
        assert!(report.target_is_proof);
        assert!(report.standard_axioms_only);
        assert!(report.zero_axioms);
        assert_eq!(report.target_cone_decls, 1);
        assert!(report.target_cone_axioms.is_empty());
        assert_eq!(report.target_cone_quots, 0);
        assert_eq!(report.target_cone_opaques, 0);
    }

    #[test]
    fn target_cone_excludes_unrelated_file_axioms_and_opaques() {
        let b = NdjsonBuilder::new();
        let n_propext = b.name_str(0, "propext");
        let n_opq = b.name_str(0, "unused_opaque");
        let n_thm = b.name_str(0, "id_prop");
        let n_p = b.name_str(0, "p");
        let n_h = b.name_str(0, "h");
        let sort0 = b.sort(0);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let p_imp_p = b.pi(n_h, b0, b1, "default");
        let ty = b.pi(n_p, sort0, p_imp_p, "default");
        let val = b.lam(n_p, sort0, b.lam(n_h, b0, b0, "default"), "default");

        b.push(json!({
            "axiom": { "name": n_propext, "levelParams": [], "type": ty, "isUnsafe": false }
        }));
        b.push(json!({
            "opaque": { "name": n_opq, "levelParams": [], "type": ty, "value": val, "isUnsafe": false }
        }));
        b.push(json!({
            "thm": { "name": n_thm, "levelParams": [], "type": ty, "value": val }
        }));

        let report = verify_impl(&b.build(), "id_prop");
        assert!(report.ok);
        assert!(report.target_found);
        assert!(report.target_is_proof);
        assert_eq!(report.axioms, vec!["propext".to_string()]);
        assert_eq!(report.opaques, 1);
        assert_eq!(report.target_cone_decls, 1);
        assert!(report.target_cone_axioms.is_empty());
        assert_eq!(report.target_cone_opaques, 0);
        assert_eq!(report.target_cone_quots, 0);
        assert!(report.zero_axioms);
    }

    #[test]
    fn inductive_cone_walks_constructors_to_catch_hidden_axiom() {
        let b = NdjsonBuilder::new();
        let n_u = b.name_str(0, "u");
        let n_ax = b.name_str(0, "hidden_ax");
        let n_wrap = b.name_str(0, "Wrap");
        let n_wrap_mk = b.name_str(n_wrap, "mk");
        let n_wrap_rec = b.name_str(n_wrap, "rec");
        let n_thm = b.name_str(0, "wrap_id");
        let n_mot = b.name_str(0, "motive");
        let n_h = b.name_str(0, "h");
        let n_x = b.name_str(0, "x");
        let n_w = b.name_str(0, "w");

        let lu = b.level_param(n_u);
        let sort0 = b.sort(0);
        let sort_u = b.sort(lu);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let b2 = b.bvar(2);

        b.push(json!({
            "axiom": { "name": n_ax, "levelParams": [], "type": sort0, "isUnsafe": false }
        }));

        let c_ax = b.cnst(n_ax, &[]);
        let c_wrap = b.cnst(n_wrap, &[]);
        let c_wrap_mk = b.cnst(n_wrap_mk, &[]);

        // inductive Wrap : Prop | mk : hidden_ax → Wrap
        let mk_ty = b.pi(n_x, c_ax, c_wrap, "default");
        // Wrap.rec.{u} : {motive : Wrap → Sort u} → ((x : hidden_ax) → motive (Wrap.mk x)) → (w : Wrap) → motive w
        let mot_ty = b.pi(n_w, c_wrap, sort_u, "default");
        let minor_ty = b.pi(n_x, c_ax, b.app(b1, b.app(c_wrap_mk, b0)), "default");
        let rec_ty = b.pi(
            n_mot,
            mot_ty,
            b.pi(n_h, minor_ty, b.pi(n_w, c_wrap, b.app(b2, b0), "default"), "default"),
            "implicit",
        );
        let rec_rhs = b.lam(
            n_mot,
            mot_ty,
            b.lam(n_h, minor_ty, b.lam(n_x, c_ax, b.app(b1, b0), "default"), "default"),
            "implicit",
        );

        b.push(json!({
            "inductive": {
                "types": [{
                    "name": n_wrap,
                    "levelParams": [],
                    "type": sort0,
                    "all": [n_wrap],
                    "ctors": [n_wrap_mk],
                    "isRec": false,
                    "isReflexive": false,
                    "numIndices": 0,
                    "numNested": 0,
                    "numParams": 0,
                    "isUnsafe": false
                }],
                "ctors": [{
                    "name": n_wrap_mk,
                    "levelParams": [],
                    "type": mk_ty,
                    "isUnsafe": false,
                    "cidx": 0,
                    "numParams": 0,
                    "numFields": 1,
                    "induct": n_wrap
                }],
                "recs": [{
                    "name": n_wrap_rec,
                    "levelParams": [n_u],
                    "type": rec_ty,
                    "isUnsafe": false,
                    "numParams": 0,
                    "numIndices": 0,
                    "numMotives": 1,
                    "numMinors": 1,
                    "all": [n_wrap],
                    "k": false,
                    "rules": [{ "ctor": n_wrap_mk, "nfields": 1, "rhs": rec_rhs }]
                }]
            }
        }));

        // theorem wrap_id : Wrap → Wrap := fun w => w (only mentions Wrap, never Wrap.mk!)
        let thm_ty = b.pi(n_w, c_wrap, c_wrap, "default");
        let thm_val = b.lam(n_w, c_wrap, b0, "default");
        b.push(json!({
            "thm": { "name": n_thm, "levelParams": [], "type": thm_ty, "value": thm_val }
        }));

        let report = verify_impl(&b.build(), "wrap_id");
        assert!(report.ok);
        assert!(report.target_found);
        assert!(report.target_is_proof);
        assert_eq!(report.target_cone_axioms, vec!["hidden_ax".to_string()]);
        assert_eq!(report.target_cone_decls, 5);
        assert!(!report.zero_axioms);
    }

    #[test]
    fn duplicate_formatted_target_name_collision_fails_closed() {
        let b = NdjsonBuilder::new();
        // Distinct NamePtrs with identical debug_print string "1":
        // Name::Str(Anon, "1") as a valid Theorem, followed by Name::Num(Anon, 1) as a valid Definition.
        let n_str_one = b.name_str(0, "1");
        let n_num_one = b.name_num(0, 1);
        let n_p = b.name_str(0, "p");
        let n_h = b.name_str(0, "h");
        let n_a = b.name_str(0, "a");
        let n_x = b.name_str(0, "x");

        let l1 = b.level_succ(0);
        let sort0 = b.sort(0);
        let sort1 = b.sort(l1);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);

        let thm_ty = b.pi(n_p, sort0, b.pi(n_h, b0, b1, "default"), "default");
        let thm_val = b.lam(n_p, sort0, b.lam(n_h, b0, b0, "default"), "default");
        b.push(json!({
            "thm": { "name": n_str_one, "levelParams": [], "type": thm_ty, "value": thm_val }
        }));

        let def_ty = b.pi(n_a, sort1, b.pi(n_x, b0, b1, "default"), "default");
        let def_val = b.lam(n_a, sort1, b.lam(n_x, b0, b0, "default"), "default");
        b.push(json!({
            "def": {
                "name": n_num_one,
                "levelParams": [],
                "type": def_ty,
                "value": def_val,
                "hints": { "regular": 1 },
                "safety": "safe"
            }
        }));

        let report = verify_impl(&b.build(), "1");
        assert!(!report.ok);
        assert!(!report.zero_axioms);
        assert!(!report.target_is_proof);
        assert!(!report.standard_axioms_only);
        assert_eq!(report.error.as_deref(), Some("ambiguous target name collision: 1"));
    }

    #[test]
    fn missing_cone_decl_fails_zero_axioms() {
        let b = NdjsonBuilder::new();
        let n_ghost = b.name_str(0, "ghost_undeclared_const");
        let n_thm = b.name_str(0, "uses_ghost");
        let n_p = b.name_str(0, "p");
        let n_h = b.name_str(0, "h");
        let sort0 = b.sort(0);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);

        let ty = b.pi(n_p, sort0, b.pi(n_h, b0, b1, "default"), "default");
        let c_ghost = b.cnst(n_ghost, &[]);
        let call_ghost = b.app(b.app(c_ghost, b1), b0);
        let val = b.lam(n_p, sort0, b.lam(n_h, b0, call_ghost, "default"), "default");
        b.push(json!({
            "thm": { "name": n_thm, "levelParams": [], "type": ty, "value": val }
        }));

        let cfg: Config = serde_json::from_str(
            r#"{
                "use_stdin": true,
                "unpermitted_axiom_hard_error": false,
                "unsafe_permit_all_axioms": true,
                "num_threads": 1,
                "nat_extension": true,
                "string_extension": true,
                "print_axioms": false,
                "print_success_message": false
            }"#,
        )
        .expect("static nanoda config must deserialize");

        let bytes = b.build();
        let (export_file, skipped) = parse_export_file(Cursor::new(bytes.as_slice()), cfg)
            .expect("NDJSON with undeclared const parses into ExportFile");
        let (&root_ptr, _) = export_file
            .declars
            .iter()
            .find(|(_, d)| export_file.with_ctx(|ctx| format!("{:?}", ctx.debug_print(d.info().name))) == "uses_ghost")
            .expect("target theorem present");

        let cone = compute_target_cone(&export_file, root_ptr, None, None);
        assert_eq!(cone.decls, 1);
        assert!(cone.axioms.is_empty());
        assert_eq!(cone.quots, 0);
        assert_eq!(cone.opaques, 0);
        assert!(cone.missing > 0, "expected missing cone decl count > 0, got {}", cone.missing);
        assert_eq!(cone.missing, 1);
        assert!(!is_pure_cic0_zero_axioms(true, true, true, &cone, skipped.len()));

        // Also verify non-zero skipped_decls fails zero_axioms even with a clean cone
        let clean_cone = TargetConeStats { decls: 1, axioms: vec![], quots: 0, opaques: 0, missing: 0 };
        assert!(is_pure_cic0_zero_axioms(true, true, true, &clean_cone, 0));
        assert!(!is_pure_cic0_zero_axioms(true, true, true, &clean_cone, 1));
    }
}
