//! Lazy-loaded in-browser Lean 4 independent kernel verifier wrapping upstream `nanoda_lib`.
//!
//! Exports a minimal zero-glue C ABI (`alloc`, `dealloc`, `verify_ndjson`) intended to run inside
//! a dedicated Web Worker so the 240Hz OLED UI never drops a frame while verifying real
//! `lean4export` v3.1.0 NDJSON proof closures on the visitor's CPU.

use nanoda_lib::env::{Declar, EnvLimit};
use nanoda_lib::expr::Expr;
use nanoda_lib::parser::parse_export_file;
use nanoda_lib::util::{Config, ExprPtr, TcCtx};
use serde::Serialize;
use std::collections::HashSet;
use std::io::Cursor;
use std::slice;

#[link(wasm_import_module = "env")]
extern "C" {
    fn on_progress(checked: u32, total: u32);
}

#[derive(Serialize)]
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
    name_nodes: usize,
    level_nodes: usize,
    expr_nodes: usize,
    target_name: String,
    target_found: bool,
    target_type: String,
    target_is_proof: bool,
    target_whnf_steps: usize,
    target_ast_nodes: usize,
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
    let (export_file, _skipped) = match parsed {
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
                standard_axioms_only: true,
                name_nodes,
                level_nodes,
                expr_nodes,
                target_name: target.to_string(),
                target_found: false,
                target_type: String::new(),
                target_is_proof: false,
                target_whnf_steps: 0,
                target_ast_nodes: 0,
                error: Some(format!("parse_export_file failed: {e}")),
            };
        }
    };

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
    let mut target_type = String::new();
    let mut target_is_proof = false;
    let mut target_whnf_steps = 0usize;
    let mut target_ast_nodes = 0usize;

    for (idx, (_name_ptr, declar)) in export_file.declars.iter().enumerate() {
        export_file.check_declar(declar);
        if (idx & 31) == 0 || idx + 1 == total {
            unsafe {
                on_progress((idx + 1) as u32, total as u32);
            }
        }
        let d_name = export_file.with_ctx(|ctx| format!("{:?}", ctx.debug_print(declar.info().name)));
        match declar {
            Declar::Axiom { .. } => axioms.push(d_name.clone()),
            Declar::Theorem { val, .. } => {
                theorems += 1;
                if !target.is_empty() && d_name == target {
                    target_found = true;
                    target_type = export_file.with_pp(|pp| pp.pp_expr(declar.info().ty));
                    target_ast_nodes = export_file.with_ctx(|ctx| count_expr_dag(ctx, *val, 100_000));
                    let (is_p, whnf_changed) = export_file.with_tc(EnvLimit::ByName(declar.info().name), |tc| {
                        let (p, _) = tc.is_proof(*val);
                        let w_ty = tc.whnf(declar.info().ty);
                        let w_val = tc.whnf(*val);
                        (p, usize::from(w_ty != declar.info().ty) + usize::from(w_val != *val))
                    });
                    target_is_proof = is_p;
                    target_whnf_steps = whnf_changed;
                }
            }
            Declar::Definition { val, .. } => {
                definitions += 1;
                if !target.is_empty() && d_name == target {
                    target_found = true;
                    target_type = export_file.with_pp(|pp| pp.pp_expr(declar.info().ty));
                    target_ast_nodes = export_file.with_ctx(|ctx| count_expr_dag(ctx, *val, 100_000));
                }
            }
            Declar::Inductive(..) => inductives += 1,
            Declar::Constructor(..) => constructors += 1,
            Declar::Recursor(..) => recursors += 1,
            Declar::Quot { .. } => quots += 1,
            Declar::Opaque { .. } => opaques += 1,
        }
    }

    axioms.sort();
    axioms.dedup();
    let standard_axioms_only = axioms
        .iter()
        .all(|a| matches!(a.as_str(), "propext" | "Classical.choice" | "Quot.sound"));

    VerifyReport {
        ok: true,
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
        name_nodes,
        level_nodes,
        expr_nodes,
        target_name: target.to_string(),
        target_found,
        target_type,
        target_is_proof,
        target_whnf_steps,
        target_ast_nodes,
        error: None,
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
