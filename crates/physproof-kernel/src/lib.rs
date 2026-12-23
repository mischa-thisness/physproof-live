//! Lazy-loaded in-browser Lean 4 independent kernel verifier wrapping upstream `nanoda_lib`.
//!
//! Exports a minimal zero-glue C ABI (`alloc`, `dealloc`, `verify_ndjson`) intended to run inside
//! a dedicated Web Worker so the 240Hz OLED UI never drops a frame while verifying real
//! `lean4export` v3.1.0 NDJSON proof closures on the visitor's CPU.

mod builtins;
mod sha256;

use nanoda_lib::env::{Declar, DeclarInfo, EnvLimit};
use nanoda_lib::expr::Expr;
use nanoda_lib::level::Level;
use nanoda_lib::name::Name;
use nanoda_lib::parser::parse_export_file;
use nanoda_lib::util::{Config, ExportFile, ExprPtr, LevelPtr, NamePtr, TcCtx};
use serde::de::{Error as _, MapAccess, Visitor};
use serde::{Deserialize, Deserializer, Serialize};
use std::collections::{HashMap, HashSet};
use std::fmt;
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
    target_ast_nodes: usize,
    target_cone_decls: usize,
    target_cone_axioms: Vec<String>,
    target_cone_quots: usize,
    target_cone_opaques: usize,
    target_cone_missing: usize,
    skipped_decls: usize,
    error: Option<String>,
    /// Names that the kernel knows by heart, but which this file defines otherwise than Lean.
    changed_builtins: Vec<builtins::Builtin>,
    /// Whether the file proves the target. `ok` alone only says that the kernel accepted every declaration.
    proves_target: bool,
    /// Why not, if it does not.
    objection: Option<String>,
}

/// Why a file does not prove its target, although the kernel may have accepted every declaration.
/// All conditions are here, so that whoever uses a report need not know them.
fn objection(r: &VerifyReport) -> Option<String> {
    let target = &r.target_name;
    if !r.ok {
        Some(r.error.clone().unwrap_or_else(|| "the kernel rejected the file".into()))
    } else if !r.target_found {
        Some(format!("the file does not contain {target}"))
    } else if !r.target_is_proof {
        Some(format!("{target} is not a proved theorem"))
    } else if !r.standard_axioms_only {
        Some(format!("the file assumes something other than Lean's three axioms: {}", r.axioms.join(", ")))
    } else if !r.changed_builtins.is_empty() {
        let names: Vec<_> = r.changed_builtins.iter().map(|b| b.name).collect();
        Some(format!("the file redefines {}, but the kernel goes by the name, not the definition", names.join(", ")))
    } else {
        None
    }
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

/// Statements longer than this are not shown. A small file can have one that is 2^40 parts long when written out.
const MAX_SHOWN_PARTS: usize = 20_000;
/// Nor those nested deeper than this. The printer calls itself for each level, and when the stack is full the whole check
/// ends without a verdict.
const MAX_SHOWN_DEPTH: usize = 250;

/// The statement as text, for the page to show.
///
/// Each variable first gets a name of its own. The exporter stores equal subterms only once, so `∀ n, ∃ k, n < k` can
/// arrive with the name `n` for both variables. And `nanoda_lib` shows `∀` as an arrow if its variable has no name, or
/// one that a macro made, even if the rest of the statement uses that variable.
fn show_statement(export: &ExportFile<'_>, statement: ExprPtr<'_>) -> String {
    export.with_ctx(|ctx| {
        let mut constants = Vec::new();
        collect_expr_consts(ctx, statement, &LiteralNames::default(), &mut HashSet::new(), &mut constants);
        let mut taken = constants.into_iter().map(|name| format_canonical_name(ctx, name)).collect();
        match with_own_names(ctx, statement, &mut taken, MAX_SHOWN_DEPTH, &mut { MAX_SHOWN_PARTS }) {
            Some(statement) => ctx.with_pp(|pp| pp.pp_expr(statement)),
            None => "(too long to show here)".into(),
        }
    })
}

/// `None` if the expression is longer or nested deeper than allowed.
fn with_own_names<'t, 'p: 't>(
    ctx: &mut TcCtx<'t, 'p>,
    e: ExprPtr<'t>,
    taken: &mut HashSet<String>,
    depth: usize,
    parts: &mut usize,
) -> Option<ExprPtr<'t>> {
    let depth = depth.checked_sub(1)?;
    *parts = parts.checked_sub(1)?;
    let mut inside = |ctx: &mut TcCtx<'t, 'p>, e| with_own_names(ctx, e, taken, depth, parts);
    Some(match ctx.read_expr(e) {
        Expr::App { fun, arg, .. } => {
            let fun = inside(ctx, fun)?;
            let arg = inside(ctx, arg)?;
            ctx.mk_app(fun, arg)
        }
        Expr::Lambda { binder_name, binder_style, binder_type, body, .. } => {
            let binder_type = inside(ctx, binder_type)?;
            let (name, body) = with_own_name(ctx, binder_name, body, taken, depth, parts)?;
            ctx.mk_lambda(name, binder_style, binder_type, body)
        }
        Expr::Pi { binder_name, binder_style, binder_type, body, .. } => {
            let binder_type = inside(ctx, binder_type)?;
            let (name, body) = with_own_name(ctx, binder_name, body, taken, depth, parts)?;
            ctx.mk_pi(name, binder_style, binder_type, body)
        }
        Expr::Let { binder_name, binder_type, val, body, nondep, .. } => {
            let binder_type = inside(ctx, binder_type)?;
            let val = inside(ctx, val)?;
            let (name, body) = with_own_name(ctx, binder_name, body, taken, depth, parts)?;
            ctx.mk_let(name, binder_type, val, body, nondep)
        }
        Expr::Proj { ty_name, idx, structure, .. } => {
            let structure = inside(ctx, structure)?;
            ctx.mk_proj(ty_name, idx, structure)
        }
        _ => e,
    })
}

/// A name for the variable that nothing around it or in the statement has, and the body in which it holds.
fn with_own_name<'t, 'p: 't>(
    ctx: &mut TcCtx<'t, 'p>,
    given: NamePtr<'t>,
    body: ExprPtr<'t>,
    taken: &mut HashSet<String>,
    depth: usize,
    parts: &mut usize,
) -> Option<(NamePtr<'t>, ExprPtr<'t>)> {
    let full = format_canonical_name(ctx, given);
    // A macro turns `k` into `k._@.Module.123._hyg.4`.
    let short = match full.split("_@").next().unwrap_or("").trim_end_matches('.') {
        "" => "x",
        short => short,
    };
    let mut own = short.to_string();
    for n in 1.. {
        if taken.insert(own.clone()) {
            break;
        }
        own = format!("{short}_{n}");
    }
    let body = with_own_names(ctx, body, taken, depth, parts)?;
    taken.remove(&own);
    let name = if own == full { given } else { ctx.str1_owned(own) };
    Some((name, body))
}

const SUPPORTED_EXPORT_FORMAT_VERSION: &str = "3.1.0";

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
enum NameSeg {
    Str(String),
    Num(u64),
}

fn collect_name_segments<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, mut ptr: NamePtr<'t>) -> Vec<NameSeg> {
    let mut rev = Vec::new();
    loop {
        match ctx.read_name(ptr) {
            Name::Anon => break,
            Name::Str(pre, s, _) => {
                rev.push(NameSeg::Str(ctx.read_string(s).as_ref().to_string()));
                ptr = pre;
            }
            Name::Num(pre, n, _) => {
                rev.push(NameSeg::Num(n));
                ptr = pre;
            }
        }
    }
    rev.reverse();
    rev
}

fn format_canonical_name<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, ptr: NamePtr<'t>) -> String {
    let segs = collect_name_segments(ctx, ptr);
    let mut out = String::new();
    for (idx, seg) in segs.iter().enumerate() {
        if idx > 0 {
            out.push('.');
        }
        match seg {
            NameSeg::Str(s) => {
                if s.is_empty() || s.contains('.') || s.contains('«') || s.contains('»') {
                    out.push('«');
                    out.push_str(s);
                    out.push('»');
                } else {
                    out.push_str(s);
                }
            }
            NameSeg::Num(n) => {
                out.push_str(&n.to_string());
            }
        }
    }
    out
}

fn name_matches_str_path<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, ptr: NamePtr<'t>, expected: &[&str]) -> bool {
    let segs = collect_name_segments(ctx, ptr);
    if segs.len() != expected.len() {
        return false;
    }
    segs.iter().zip(expected.iter()).all(|(seg, &exp)| matches!(seg, NameSeg::Str(s) if s == exp))
}

fn name_matches_target<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, ptr: NamePtr<'t>, target: &str) -> bool {
    if target.is_empty() {
        return false;
    }
    let parts: Vec<&str> = target.split('.').collect();
    let segs = collect_name_segments(ctx, ptr);
    if segs.len() != parts.len() {
        return false;
    }
    segs.iter().zip(parts.iter()).all(|(seg, &part)| match seg {
        NameSeg::Str(s) => !s.contains('.') && s == part,
        NameSeg::Num(n) => n.to_string() == part,
    })
}

fn is_level_zero<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, l: LevelPtr<'t>) -> bool {
    matches!(ctx.read_level(l), Level::Zero)
}

fn is_level_one<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, l: LevelPtr<'t>) -> bool {
    match ctx.read_level(l) {
        Level::Succ(pred, _) => is_level_zero(ctx, pred),
        _ => false,
    }
}

fn is_level_param<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, l: LevelPtr<'t>, expected: LevelPtr<'t>) -> bool {
    match (ctx.read_level(l), ctx.read_level(expected)) {
        (Level::Param(a, _), Level::Param(b, _)) => a == b,
        _ => false,
    }
}

fn is_sort_zero<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, e: ExprPtr<'t>) -> bool {
    matches!(ctx.read_expr(e), Expr::Sort { level, .. } if is_level_zero(ctx, level))
}

fn is_sort_param<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, e: ExprPtr<'t>, u: LevelPtr<'t>) -> bool {
    matches!(ctx.read_expr(e), Expr::Sort { level, .. } if is_level_param(ctx, level, u))
}

fn is_var<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, e: ExprPtr<'t>, idx: u16) -> bool {
    matches!(ctx.read_expr(e), Expr::Var { dbj_idx, .. } if dbj_idx == idx)
}

fn as_pi<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, e: ExprPtr<'t>) -> Option<(ExprPtr<'t>, ExprPtr<'t>)> {
    match ctx.read_expr(e) {
        Expr::Pi { binder_type, body, .. } => Some((binder_type, body)),
        _ => None,
    }
}

fn as_app<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, e: ExprPtr<'t>) -> Option<(ExprPtr<'t>, ExprPtr<'t>)> {
    match ctx.read_expr(e) {
        Expr::App { fun, arg, .. } => Some((fun, arg)),
        _ => None,
    }
}

fn as_const_apps<'t, 'p: 't>(
    ctx: &TcCtx<'t, 'p>,
    mut e: ExprPtr<'t>,
) -> Option<(NamePtr<'t>, Vec<LevelPtr<'t>>, Vec<ExprPtr<'t>>)> {
    let mut args = Vec::new();
    while let Some((fun, arg)) = as_app(ctx, e) {
        args.push(arg);
        e = fun;
    }
    args.reverse();
    match ctx.read_expr(e) {
        Expr::Const { name, levels, .. } => {
            let lvls = ctx.read_levels(levels).to_vec();
            Some((name, lvls, args))
        }
        _ => None,
    }
}

fn is_rel_type<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, e: ExprPtr<'t>, left_var: u16, right_var: u16) -> bool {
    let Some((t1, b1)) = as_pi(ctx, e) else { return false };
    let Some((t2, b2)) = as_pi(ctx, b1) else { return false };
    is_var(ctx, t1, left_var) && is_var(ctx, t2, right_var) && is_sort_zero(ctx, b2)
}

fn is_const_eq_app<'t, 'p: 't>(
    ctx: &TcCtx<'t, 'p>,
    e: ExprPtr<'t>,
    check_lvl: impl FnOnce(&TcCtx<'t, 'p>, LevelPtr<'t>) -> bool,
) -> Option<(ExprPtr<'t>, ExprPtr<'t>, ExprPtr<'t>)> {
    let (name, lvls, args) = as_const_apps(ctx, e)?;
    if !name_matches_str_path(ctx, name, &["Eq"]) || lvls.len() != 1 || args.len() != 3 {
        return None;
    }
    if !check_lvl(ctx, lvls[0]) {
        return None;
    }
    Some((args[0], args[1], args[2]))
}

fn is_const_iff_app<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, e: ExprPtr<'t>) -> Option<(ExprPtr<'t>, ExprPtr<'t>)> {
    let (name, lvls, args) = as_const_apps(ctx, e)?;
    if !name_matches_str_path(ctx, name, &["Iff"]) || !lvls.is_empty() || args.len() != 2 {
        return None;
    }
    Some((args[0], args[1]))
}

fn is_const_nonempty_app<'t, 'p: 't>(
    ctx: &TcCtx<'t, 'p>,
    e: ExprPtr<'t>,
    u: LevelPtr<'t>,
) -> Option<ExprPtr<'t>> {
    let (name, lvls, args) = as_const_apps(ctx, e)?;
    if !name_matches_str_path(ctx, name, &["Nonempty"]) || lvls.len() != 1 || args.len() != 1 {
        return None;
    }
    if !is_level_param(ctx, lvls[0], u) {
        return None;
    }
    Some(args[0])
}

fn is_const_quot_app<'t, 'p: 't>(
    ctx: &TcCtx<'t, 'p>,
    e: ExprPtr<'t>,
    u: LevelPtr<'t>,
) -> Option<(ExprPtr<'t>, ExprPtr<'t>)> {
    let (name, lvls, args) = as_const_apps(ctx, e)?;
    if !name_matches_str_path(ctx, name, &["Quot"]) || lvls.len() != 1 || args.len() != 2 {
        return None;
    }
    if !is_level_param(ctx, lvls[0], u) {
        return None;
    }
    Some((args[0], args[1]))
}

fn is_const_quot_mk_app<'t, 'p: 't>(
    ctx: &TcCtx<'t, 'p>,
    e: ExprPtr<'t>,
    u: LevelPtr<'t>,
) -> Option<(ExprPtr<'t>, ExprPtr<'t>, ExprPtr<'t>)> {
    let (name, lvls, args) = as_const_apps(ctx, e)?;
    if !name_matches_str_path(ctx, name, &["Quot", "mk"]) || lvls.len() != 1 || args.len() != 3 {
        return None;
    }
    if !is_level_param(ctx, lvls[0], u) {
        return None;
    }
    Some((args[0], args[1], args[2]))
}

fn find_single_decl_by_path<'a, 't, 'p: 't>(
    export_file: &'a ExportFile<'p>,
    ctx: &TcCtx<'t, 'p>,
    path: &[&str],
) -> Option<(NamePtr<'p>, &'a Declar<'p>)> {
    let mut found = None;
    for (ptr, decl) in export_file.declars.iter() {
        if name_matches_str_path(ctx, *ptr, path) {
            if found.is_some() {
                return None;
            }
            found = Some((*ptr, decl));
        }
    }
    found
}

fn verify_canonical_eq_inductive<'t, 'p: 't>(export_file: &ExportFile<'p>, ctx: &TcCtx<'t, 'p>) -> bool {
    let Some((ind_ptr, Declar::Inductive(_))) = find_single_decl_by_path(export_file, ctx, &["Eq"]) else {
        return false;
    };
    let ind_info = export_file.declars.get(&ind_ptr).unwrap().info();
    let uparams = ctx.read_levels(ind_info.uparams);
    if uparams.len() != 1 {
        return false;
    }
    let u = uparams[0];
    // Eq.{u} : Sort u -> #0 -> #1 -> Prop
    let Some((t0, b0)) = as_pi(ctx, ind_info.ty) else { return false };
    if !is_sort_param(ctx, t0, u) || !is_rel_type(ctx, b0, 0, 1) {
        return false;
    }
    // Strictly 1 constructor targeting Eq: Eq.refl.{u} : Sort u -> #0 -> Eq.{u} #1 #0 #0
    let mut ctors = Vec::new();
    for (_, decl) in export_file.declars.iter() {
        if let Declar::Constructor(c) = decl {
            if c.inductive_name == ind_ptr {
                ctors.push(c);
            }
        }
    }
    if ctors.len() != 1 {
        return false;
    }
    let c = ctors[0];
    if !name_matches_str_path(ctx, c.info.name, &["Eq", "refl"]) || c.num_params != 2 || c.num_fields != 0 {
        return false;
    }
    let c_ups = ctx.read_levels(c.info.uparams);
    if c_ups.len() != 1 {
        return false;
    }
    let cu = c_ups[0];
    let Some((ct0, cb0)) = as_pi(ctx, c.info.ty) else { return false };
    let Some((ct1, cb1)) = as_pi(ctx, cb0) else { return false };
    if !is_sort_param(ctx, ct0, cu) || !is_var(ctx, ct1, 0) {
        return false;
    }
    let Some((eq_ty, eq_l, eq_r)) = is_const_eq_app(ctx, cb1, |ctx, l| is_level_param(ctx, l, cu)) else {
        return false;
    };
    is_var(ctx, eq_ty, 1) && is_var(ctx, eq_l, 0) && is_var(ctx, eq_r, 0)
}

fn verify_canonical_iff_inductive<'t, 'p: 't>(export_file: &ExportFile<'p>, ctx: &TcCtx<'t, 'p>) -> bool {
    let Some((ind_ptr, Declar::Inductive(_))) = find_single_decl_by_path(export_file, ctx, &["Iff"]) else {
        return false;
    };
    let ind_info = export_file.declars.get(&ind_ptr).unwrap().info();
    if !ctx.read_levels(ind_info.uparams).is_empty() {
        return false;
    }
    // Iff : Prop -> Prop -> Prop
    let Some((t0, b0)) = as_pi(ctx, ind_info.ty) else { return false };
    let Some((t1, b1)) = as_pi(ctx, b0) else { return false };
    if !is_sort_zero(ctx, t0) || !is_sort_zero(ctx, t1) || !is_sort_zero(ctx, b1) {
        return false;
    }
    // Strictly 1 constructor: Iff.intro : Prop -> Prop -> (#1 -> #1) -> (#1 -> #3) -> Iff #3 #2
    let mut ctors = Vec::new();
    for (_, decl) in export_file.declars.iter() {
        if let Declar::Constructor(c) = decl {
            if c.inductive_name == ind_ptr {
                ctors.push(c);
            }
        }
    }
    if ctors.len() != 1 {
        return false;
    }
    let c = ctors[0];
    if !name_matches_str_path(ctx, c.info.name, &["Iff", "intro"])
        || c.num_params != 2
        || c.num_fields != 2
        || !ctx.read_levels(c.info.uparams).is_empty()
    {
        return false;
    }
    let Some((ct0, cb0)) = as_pi(ctx, c.info.ty) else { return false };
    let Some((ct1, cb1)) = as_pi(ctx, cb0) else { return false };
    let Some((ct2, cb2)) = as_pi(ctx, cb1) else { return false };
    let Some((ct3, cb3)) = as_pi(ctx, cb2) else { return false };
    if !is_sort_zero(ctx, ct0) || !is_sort_zero(ctx, ct1) {
        return false;
    }
    let Some((mp_a, mp_b)) = as_pi(ctx, ct2) else { return false };
    let Some((mpr_b, mpr_a)) = as_pi(ctx, ct3) else { return false };
    if !(is_var(ctx, mp_a, 1) && is_var(ctx, mp_b, 1) && is_var(ctx, mpr_b, 1) && is_var(ctx, mpr_a, 3)) {
        return false;
    }
    let Some((iff_a, iff_b)) = is_const_iff_app(ctx, cb3) else { return false };
    is_var(ctx, iff_a, 3) && is_var(ctx, iff_b, 2)
}

fn verify_canonical_nonempty_inductive<'t, 'p: 't>(export_file: &ExportFile<'p>, ctx: &TcCtx<'t, 'p>) -> bool {
    let Some((ind_ptr, Declar::Inductive(_))) = find_single_decl_by_path(export_file, ctx, &["Nonempty"]) else {
        return false;
    };
    let ind_info = export_file.declars.get(&ind_ptr).unwrap().info();
    let uparams = ctx.read_levels(ind_info.uparams);
    if uparams.len() != 1 {
        return false;
    }
    let u = uparams[0];
    // Nonempty.{u} : Sort u -> Prop
    let Some((t0, b0)) = as_pi(ctx, ind_info.ty) else { return false };
    if !is_sort_param(ctx, t0, u) || !is_sort_zero(ctx, b0) {
        return false;
    }
    let mut ctors = Vec::new();
    for (_, decl) in export_file.declars.iter() {
        if let Declar::Constructor(c) = decl {
            if c.inductive_name == ind_ptr {
                ctors.push(c);
            }
        }
    }
    if ctors.len() != 1 {
        return false;
    }
    let c = ctors[0];
    if !name_matches_str_path(ctx, c.info.name, &["Nonempty", "intro"]) || c.num_params != 1 || c.num_fields != 1 {
        return false;
    }
    let c_ups = ctx.read_levels(c.info.uparams);
    if c_ups.len() != 1 {
        return false;
    }
    let cu = c_ups[0];
    let Some((ct0, cb0)) = as_pi(ctx, c.info.ty) else { return false };
    let Some((ct1, cb1)) = as_pi(ctx, cb0) else { return false };
    if !is_sort_param(ctx, ct0, cu) || !is_var(ctx, ct1, 0) {
        return false;
    }
    let Some(ne_arg) = is_const_nonempty_app(ctx, cb1, cu) else { return false };
    is_var(ctx, ne_arg, 1)
}

fn verify_canonical_quot_decls<'t, 'p: 't>(export_file: &ExportFile<'p>, ctx: &TcCtx<'t, 'p>) -> bool {
    let Some((_, Declar::Quot { info: q_info })) = find_single_decl_by_path(export_file, ctx, &["Quot"]) else {
        return false;
    };
    let q_ups = ctx.read_levels(q_info.uparams);
    if q_ups.len() != 1 {
        return false;
    }
    let qu = q_ups[0];
    let Some((qt0, qb0)) = as_pi(ctx, q_info.ty) else { return false };
    let Some((qt1, qb1)) = as_pi(ctx, qb0) else { return false };
    if !is_sort_param(ctx, qt0, qu) || !is_rel_type(ctx, qt1, 0, 1) || !is_sort_param(ctx, qb1, qu) {
        return false;
    }

    let Some((_, Declar::Quot { info: mk_info })) = find_single_decl_by_path(export_file, ctx, &["Quot", "mk"]) else {
        return false;
    };
    let mk_ups = ctx.read_levels(mk_info.uparams);
    if mk_ups.len() != 1 {
        return false;
    }
    let mu = mk_ups[0];
    let Some((mt0, mb0)) = as_pi(ctx, mk_info.ty) else { return false };
    let Some((mt1, mb1)) = as_pi(ctx, mb0) else { return false };
    let Some((mt2, mb2)) = as_pi(ctx, mb1) else { return false };
    if !is_sort_param(ctx, mt0, mu) || !is_rel_type(ctx, mt1, 0, 1) || !is_var(ctx, mt2, 1) {
        return false;
    }
    let Some((qa, qr)) = is_const_quot_app(ctx, mb2, mu) else { return false };
    is_var(ctx, qa, 2) && is_var(ctx, qr, 1)
}

fn is_canonical_standard_axiom<'t, 'p: 't>(
    export_file: &ExportFile<'p>,
    ctx: &TcCtx<'t, 'p>,
    info: &DeclarInfo<'p>,
) -> bool {
    if name_matches_str_path(ctx, info.name, &["propext"]) {
        if !ctx.read_levels(info.uparams).is_empty() {
            return false;
        }
        // propext : ∀ {a b : Prop}, Iff a b → Eq.{1} Prop a b
        let Some((t0, b0)) = as_pi(ctx, info.ty) else { return false };
        let Some((t1, b1)) = as_pi(ctx, b0) else { return false };
        let Some((t2, b2)) = as_pi(ctx, b1) else { return false };
        if !is_sort_zero(ctx, t0) || !is_sort_zero(ctx, t1) {
            return false;
        }
        let Some((ia, ib)) = is_const_iff_app(ctx, t2) else { return false };
        if !is_var(ctx, ia, 1) || !is_var(ctx, ib, 0) {
            return false;
        }
        let Some((eq_ty, eq_l, eq_r)) = is_const_eq_app(ctx, b2, is_level_one) else { return false };
        if !(is_sort_zero(ctx, eq_ty) && is_var(ctx, eq_l, 2) && is_var(ctx, eq_r, 1)) {
            return false;
        }
        return verify_canonical_iff_inductive(export_file, ctx)
            && verify_canonical_eq_inductive(export_file, ctx);
    }

    if name_matches_str_path(ctx, info.name, &["Classical", "choice"]) {
        let uparams = ctx.read_levels(info.uparams);
        if uparams.len() != 1 {
            return false;
        }
        let u = uparams[0];
        // Classical.choice.{u} : ∀ {α : Sort u}, Nonempty.{u} α → α
        let Some((t0, b0)) = as_pi(ctx, info.ty) else { return false };
        let Some((t1, b1)) = as_pi(ctx, b0) else { return false };
        if !is_sort_param(ctx, t0, u) || !is_var(ctx, b1, 1) {
            return false;
        }
        let Some(ne_arg) = is_const_nonempty_app(ctx, t1, u) else { return false };
        if !is_var(ctx, ne_arg, 0) {
            return false;
        }
        return verify_canonical_nonempty_inductive(export_file, ctx);
    }

    if name_matches_str_path(ctx, info.name, &["Quot", "sound"]) {
        let uparams = ctx.read_levels(info.uparams);
        if uparams.len() != 1 {
            return false;
        }
        let u = uparams[0];
        // Quot.sound.{u} : ∀ {α : Sort u} {r : α → α → Prop} {a b : α}, r a b → Eq.{u} (Quot.{u} α r) (Quot.mk.{u} α r a) (Quot.mk.{u} α r b)
        let Some((t0, b0)) = as_pi(ctx, info.ty) else { return false };
        let Some((t1, b1)) = as_pi(ctx, b0) else { return false };
        let Some((t2, b2)) = as_pi(ctx, b1) else { return false };
        let Some((t3, b3)) = as_pi(ctx, b2) else { return false };
        let Some((t4, b4)) = as_pi(ctx, b3) else { return false };
        if !is_sort_param(ctx, t0, u)
            || !is_rel_type(ctx, t1, 0, 1)
            || !is_var(ctx, t2, 1)
            || !is_var(ctx, t3, 2)
        {
            return false;
        }
        let Some((rab_f, rab_b)) = as_app(ctx, t4) else { return false };
        let Some((rab_r, rab_a)) = as_app(ctx, rab_f) else { return false };
        if !(is_var(ctx, rab_r, 2) && is_var(ctx, rab_a, 1) && is_var(ctx, rab_b, 0)) {
            return false;
        }
        let Some((eq_ty, eq_l, eq_r)) =
            is_const_eq_app(ctx, b4, |ctx, l| is_level_param(ctx, l, u))
        else {
            return false;
        };
        let Some((qa, qr)) = is_const_quot_app(ctx, eq_ty, u) else { return false };
        let Some((la, lr, lv)) = is_const_quot_mk_app(ctx, eq_l, u) else { return false };
        let Some((ra, rr, rv)) = is_const_quot_mk_app(ctx, eq_r, u) else { return false };
        if !(is_var(ctx, qa, 4)
            && is_var(ctx, qr, 3)
            && is_var(ctx, la, 4)
            && is_var(ctx, lr, 3)
            && is_var(ctx, lv, 2)
            && is_var(ctx, ra, 4)
            && is_var(ctx, rr, 3)
            && is_var(ctx, rv, 1))
        {
            return false;
        }
        return verify_canonical_eq_inductive(export_file, ctx)
            && verify_canonical_quot_decls(export_file, ctx);
    }

    false
}

#[derive(Debug, Clone)]
enum RawLevel {
    Zero,
    Other,
    Param(u32),
}

#[derive(Debug, Clone)]
enum RawExpr {
    BVar(u32),
    Sort,
    Const(u32, Vec<u32>),
    App(u32, u32),
    Lam(u32, u32),
    ForallE(u32, u32),
    LetE(u32, u32, u32),
    Proj(u32, u32),
    MData(u32),
    Lit,
}

#[derive(Debug, Clone, Copy)]
struct RawIndMeta {
    num_indices: u64,
    ctors_len: usize,
    ctor_num_fields: usize,
}

struct PreflightMeta {
    lean_version: String,
    exporter: String,
    format_version: String,
    name_nodes: usize,
    level_nodes: usize,
    expr_nodes: usize,
}

/// One line of the file. A key may appear only once: of two, `nanoda_lib` would use the first and the checks below the last.
struct Record(serde_json::Map<String, serde_json::Value>);

impl<'de> Deserialize<'de> for Record {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct Entries;

        impl<'de> Visitor<'de> for Entries {
            type Value = Record;

            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("an object")
            }

            fn visit_map<A: MapAccess<'de>>(self, mut entries: A) -> Result<Record, A::Error> {
                let mut map = serde_json::Map::new();
                while let Some((key, value)) = entries.next_entry::<String, serde_json::Value>()? {
                    if map.contains_key(&key) {
                        return Err(A::Error::custom(format!("repeated key {key:?}")));
                    }
                    map.insert(key, value);
                }
                Ok(Record(map))
            }
        }

        deserializer.deserialize_map(Entries)
    }
}

const NDJSON_KIND_KEYS: [&str; 10] = [
    "meta",
    "in",
    "il",
    "ie",
    "thm",
    "def",
    "axiom",
    "opaque",
    "quot",
    "inductive",
];

fn raw_unwrap_mdata(exprs: &[RawExpr], mut eid: u32) -> Option<u32> {
    let mut hops = 0usize;
    while let Some(RawExpr::MData(inner)) = exprs.get(eid as usize) {
        eid = *inner;
        hops += 1;
        if hops > exprs.len() {
            return None;
        }
    }
    if (eid as usize) < exprs.len() {
        Some(eid)
    } else {
        None
    }
}

fn raw_expr_contains_any_const(exprs: &[RawExpr], root: u32, targets: &HashSet<u32>) -> bool {
    let mut stack = vec![root];
    let mut seen: HashSet<u32> = HashSet::new();
    while let Some(eid) = stack.pop() {
        if !seen.insert(eid) {
            continue;
        }
        match exprs.get(eid as usize) {
            Some(RawExpr::Const(n, _)) => {
                if targets.contains(n) {
                    return true;
                }
            }
            Some(RawExpr::App(f, a)) | Some(RawExpr::Lam(f, a)) | Some(RawExpr::ForallE(f, a)) => {
                stack.push(*f);
                stack.push(*a);
            }
            Some(RawExpr::LetE(t, v, b)) => {
                stack.push(*t);
                stack.push(*v);
                stack.push(*b);
            }
            Some(RawExpr::Proj(tn, s)) => {
                if targets.contains(tn) {
                    return true;
                }
                stack.push(*s);
            }
            Some(RawExpr::MData(inner)) => stack.push(*inner),
            _ => {}
        }
    }
    false
}

fn raw_level_is_param_matching(
    levels: &[RawLevel],
    names: &[Vec<NameSeg>],
    lid: u32,
    expected_lp_nid: u32,
) -> bool {
    match levels.get(lid as usize) {
        Some(RawLevel::Param(p_nid)) => {
            names.get(*p_nid as usize) == names.get(expected_lp_nid as usize)
        }
        _ => false,
    }
}

fn check_ctor_self_nested(
    exprs: &[RawExpr],
    levels: &[RawLevel],
    names: &[Vec<NameSeg>],
    root: u32,
    block_type_ids: &HashSet<u32>,
    ctor_lps: &[u32],
    num_params: usize,
) -> Result<(), String> {
    let mut stack: Vec<(u32, usize)> = vec![(root, 0)];
    let mut visited: HashSet<(u32, usize)> = HashSet::new();
    while let Some((raw_e, depth)) = stack.pop() {
        let Some(e) = raw_unwrap_mdata(exprs, raw_e) else {
            return Err(format!("dangling or cyclic expr id {raw_e}"));
        };
        if !visited.insert((e, depth)) {
            continue;
        }
        match &exprs[e as usize] {
            RawExpr::App(_, _) | RawExpr::Const(_, _) => {
                let mut args: Vec<u32> = Vec::new();
                let mut cur = e;
                while let Some(RawExpr::App(f, a)) = exprs.get(cur as usize) {
                    args.push(*a);
                    let Some(nf) = raw_unwrap_mdata(exprs, *f) else {
                        return Err(format!("dangling expr id {f}"));
                    };
                    cur = nf;
                }
                args.reverse();
                match &exprs[cur as usize] {
                    RawExpr::Const(name, us) if block_type_ids.contains(name) => {
                        for &a in &args {
                            if raw_expr_contains_any_const(exprs, a, block_type_ids) {
                                return Err(
                                    "self-nested inductive occurrence inside inductive argument (nanoda_lib#101 guard)"
                                        .to_string(),
                                );
                            }
                        }
                        if us.len() != ctor_lps.len() {
                            return Err(
                                "inductive recursive occurrence universe arity mismatch (nanoda_lib#101 guard)"
                                    .to_string(),
                            );
                        }
                        for (&u_lid, &lp_nid) in us.iter().zip(ctor_lps.iter()) {
                            if !raw_level_is_param_matching(levels, names, u_lid, lp_nid) {
                                return Err(
                                    "inductive recursive occurrence uses non-parameter level (nanoda_lib#95/#101 guard)"
                                        .to_string(),
                                );
                            }
                        }
                        if args.len() < num_params {
                            return Err(
                                "inductive recursive occurrence under-applied to parameters (nanoda_lib#101 guard)"
                                    .to_string(),
                            );
                        }
                        if depth < num_params {
                            return Err(
                                "inductive recursive occurrence outside parameter telescope (nanoda_lib#101 guard)"
                                    .to_string(),
                            );
                        }
                        for j in 0..num_params {
                            let Some(aj) = raw_unwrap_mdata(exprs, args[j]) else {
                                return Err("dangling inductive parameter arg".to_string());
                            };
                            let expected = (depth - 1 - j) as u32;
                            match exprs.get(aj as usize) {
                                Some(RawExpr::BVar(b)) if *b == expected => {}
                                _ => {
                                    return Err(
                                        "non-uniform/self-nested inductive parameter argument (nanoda_lib#101 guard)"
                                            .to_string(),
                                    );
                                }
                            }
                        }
                        for &a in &args[num_params..] {
                            stack.push((a, depth));
                        }
                    }
                    _ => {
                        if !matches!(exprs[cur as usize], RawExpr::Const(_, _)) {
                            stack.push((cur, depth));
                        }
                        for a in args {
                            stack.push((a, depth));
                        }
                    }
                }
            }
            RawExpr::Lam(ty, body) | RawExpr::ForallE(ty, body) => {
                stack.push((*ty, depth));
                stack.push((*body, depth + 1));
            }
            RawExpr::LetE(ty, val, body) => {
                stack.push((*ty, depth));
                stack.push((*val, depth));
                stack.push((*body, depth + 1));
            }
            RawExpr::Proj(_, s) => {
                stack.push((*s, depth));
            }
            RawExpr::BVar(_) | RawExpr::Sort | RawExpr::Lit | RawExpr::MData(_) => {}
        }
    }
    Ok(())
}

fn preflight_validate_ndjson(raw: &[u8]) -> Result<PreflightMeta, (PreflightMeta, String)> {
    let mut lean_ver = String::new();
    let mut exporter = String::new();
    let mut fmt_ver = String::new();
    let mut saw_meta = false;

    let mut names: Vec<Vec<NameSeg>> = vec![Vec::new()];
    let mut levels: Vec<RawLevel> = vec![RawLevel::Zero];
    let mut exprs: Vec<RawExpr> = Vec::new();
    let mut seen_decl_ids: HashSet<u32> = HashSet::new();
    let mut seen_decl_paths: HashSet<Vec<NameSeg>> = HashSet::new();
    let mut ind_meta: HashMap<u32, RawIndMeta> = HashMap::new();
    let mut proj_sites: Vec<(u32, u32, usize)> = Vec::new();

    let mk_meta = |lv: &str, ex: &str, fv: &str, nn: usize, ln: usize, en: usize| PreflightMeta {
        lean_version: lv.to_string(),
        exporter: ex.to_string(),
        format_version: fv.to_string(),
        name_nodes: nn,
        level_nodes: ln,
        expr_nodes: en,
    };

    let parse_u32_arr = |val: Option<&serde_json::Value>, field: &str, lineno: usize| -> Result<Vec<u32>, String> {
        let Some(arr) = val.and_then(|v| v.as_array()) else {
            return Err(format!("line {lineno}: missing array field '{field}'"));
        };
        let mut out = Vec::with_capacity(arr.len());
        for item in arr {
            let Some(u) = item.as_u64().and_then(|n| u32::try_from(n).ok()) else {
                return Err(format!("line {lineno}: invalid u32 in '{field}'"));
            };
            out.push(u);
        }
        Ok(out)
    };

    for (line_idx, raw_line) in raw.split(|&b| b == b'\n').enumerate() {
        let lineno = line_idx + 1;
        let trimmed = raw_line
            .iter()
            .position(|&b| !b.is_ascii_whitespace())
            .map(|start| {
                let end = raw_line
                    .iter()
                    .rposition(|&b| !b.is_ascii_whitespace())
                    .map_or(start, |p| p + 1);
                &raw_line[start..end]
            })
            .unwrap_or(&[]);
        if trimmed.is_empty() {
            continue;
        }
        let Record(map) = match serde_json::from_slice(trimmed) {
            Ok(record) => record,
            Err(e) => {
                return Err((
                    mk_meta(&lean_ver, &exporter, &fmt_ver, names.len().saturating_sub(1), levels.len().saturating_sub(1), exprs.len()),
                    format!("line {lineno}: invalid JSON: {e}"),
                ));
            }
        };

        let mut matched_kind: Option<&'static str> = None;
        let mut matched_count = 0usize;
        for &k in &NDJSON_KIND_KEYS {
            if map.contains_key(k) {
                matched_kind = Some(k);
                matched_count += 1;
            }
        }
        if matched_count != 1 {
            return Err((
                mk_meta(&lean_ver, &exporter, &fmt_ver, names.len().saturating_sub(1), levels.len().saturating_sub(1), exprs.len()),
                format!(
                    "line {lineno}: NDJSON object must contain exactly 1 record kind (found {matched_count}, nanoda_lib#96 guard)"
                ),
            ));
        }
        let kind = matched_kind.unwrap();

        macro_rules! fail {
            ($msg:expr) => {
                return Err((
                    mk_meta(
                        &lean_ver,
                        &exporter,
                        &fmt_ver,
                        names.len().saturating_sub(1),
                        levels.len().saturating_sub(1),
                        exprs.len(),
                    ),
                    $msg,
                ))
            };
        }

        let mut register_decl = |nid: u32, dkind: &str, lps: &[u32]| -> Result<(), String> {
            let Some(segs) = names.get(nid as usize) else {
                return Err(format!("line {lineno}: dangling name id {nid} in {dkind}"));
            };
            if nid == 0 || segs.is_empty() {
                return Err(format!("line {lineno}: anonymous declaration name in {dkind}"));
            }
            if !seen_decl_ids.insert(nid) || !seen_decl_paths.insert(segs.clone()) {
                return Err(format!(
                    "line {lineno}: duplicate declaration name across kinds (nanoda_lib#96 guard)"
                ));
            }
            // lean4#17202: prelude-free universe-polymorphic Bool / Bool.true spoof guard
            let is_bool_root = segs.len() == 1 && matches!(&segs[0], NameSeg::Str(s) if s == "Bool");
            let is_bool_ctor = segs.len() == 2
                && matches!(&segs[0], NameSeg::Str(s) if s == "Bool")
                && matches!(&segs[1], NameSeg::Str(s) if s == "true" || s == "false");
            if (is_bool_root || is_bool_ctor) && !lps.is_empty() {
                return Err(format!(
                    "line {lineno}: universe-polymorphic Bool/Bool.true forbidden (lean4#17202 guard)"
                ));
            }
            if dkind == "inductive" && is_bool_ctor {
                return Err(format!(
                    "line {lineno}: inductive declaration named Bool.true/Bool.false forbidden (lean4#17202 guard)"
                ));
            }
            Ok(())
        };

        match kind {
            "meta" => {
                if map.len() != 1 {
                    fail!(format!("line {lineno}: extra top-level keys on meta record (nanoda_lib#96 guard)"));
                }
                if saw_meta {
                    fail!(format!("line {lineno}: duplicate meta record"));
                }
                saw_meta = true;
                let m = &map["meta"];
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
                exporter = if ev.is_empty() {
                    en.to_string()
                } else {
                    format!("{en} {ev}")
                };
                fmt_ver = m
                    .get("format")
                    .and_then(|x| x.get("version"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .to_string();
                if fmt_ver != SUPPORTED_EXPORT_FORMAT_VERSION {
                    let msg = if fmt_ver.is_empty() {
                        format!(
                            "parse_export_file rejected: missing meta.format.version (expected \"{SUPPORTED_EXPORT_FORMAT_VERSION}\")"
                        )
                    } else {
                        format!(
                            "unsupported lean4export format.version \"{fmt_ver}\" (physproof-kernel requires \"{SUPPORTED_EXPORT_FORMAT_VERSION}\")"
                        )
                    };
                    fail!(msg);
                }
            }
            "in" => {
                if map.len() != 2 {
                    fail!(format!("line {lineno}: invalid key count on 'in' record (nanoda_lib#96 guard)"));
                }
                let Some(nid) = map["in"].as_u64().and_then(|v| u32::try_from(v).ok()) else {
                    fail!(format!("line {lineno}: invalid 'in' id"));
                };
                if nid as usize != names.len() {
                    fail!(format!(
                        "line {lineno}: non-continuous or duplicate 'in' id {nid} (expected {})",
                        names.len()
                    ));
                }
                if let Some(sobj) = map.get("str").and_then(|v| v.as_object()) {
                    let Some(pre) = sobj.get("pre").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) else {
                        fail!(format!("line {lineno}: invalid str.pre"));
                    };
                    let Some(s) = sobj.get("str").and_then(|v| v.as_str()) else {
                        fail!(format!("line {lineno}: invalid str.str"));
                    };
                    let Some(mut parent) = names.get(pre as usize).cloned() else {
                        fail!(format!("line {lineno}: dangling str.pre {pre}"));
                    };
                    parent.push(NameSeg::Str(s.to_string()));
                    names.push(parent);
                } else if let Some(nobj) = map.get("num").and_then(|v| v.as_object()) {
                    let Some(pre) = nobj.get("pre").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) else {
                        fail!(format!("line {lineno}: invalid num.pre"));
                    };
                    let Some(num) = nobj.get("i").and_then(|v| v.as_u64()) else {
                        fail!(format!("line {lineno}: invalid num.i"));
                    };
                    let Some(mut parent) = names.get(pre as usize).cloned() else {
                        fail!(format!("line {lineno}: dangling num.pre {pre}"));
                    };
                    parent.push(NameSeg::Num(num));
                    names.push(parent);
                } else {
                    fail!(format!("line {lineno}: invalid 'in' payload key"));
                }
            }
            "il" => {
                if map.len() != 2 {
                    fail!(format!("line {lineno}: invalid key count on 'il' record (nanoda_lib#96 guard)"));
                }
                let Some(lid) = map["il"].as_u64().and_then(|v| u32::try_from(v).ok()) else {
                    fail!(format!("line {lineno}: invalid 'il' id"));
                };
                if lid as usize != levels.len() {
                    fail!(format!(
                        "line {lineno}: non-continuous or duplicate 'il' id {lid} (expected {})",
                        levels.len()
                    ));
                }
                let lv = if let Some(p) = map.get("succ").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) {
                    if (p as usize) >= levels.len() {
                        fail!(format!("line {lineno}: dangling succ level {p}"));
                    }
                    RawLevel::Other
                } else if let Some(arr) = map.get("max").and_then(|v| v.as_array()) {
                    if arr.len() != 2 {
                        fail!(format!("line {lineno}: invalid max level arity"));
                    }
                    let (Some(a), Some(b)) = (
                        arr[0].as_u64().and_then(|v| u32::try_from(v).ok()),
                        arr[1].as_u64().and_then(|v| u32::try_from(v).ok()),
                    ) else {
                        fail!(format!("line {lineno}: invalid max level ids"));
                    };
                    if (a as usize) >= levels.len() || (b as usize) >= levels.len() {
                        fail!(format!("line {lineno}: dangling max level ids"));
                    }
                    RawLevel::Other
                } else if let Some(arr) = map.get("imax").and_then(|v| v.as_array()) {
                    if arr.len() != 2 {
                        fail!(format!("line {lineno}: invalid imax level arity"));
                    }
                    let (Some(a), Some(b)) = (
                        arr[0].as_u64().and_then(|v| u32::try_from(v).ok()),
                        arr[1].as_u64().and_then(|v| u32::try_from(v).ok()),
                    ) else {
                        fail!(format!("line {lineno}: invalid imax level ids"));
                    };
                    if (a as usize) >= levels.len() || (b as usize) >= levels.len() {
                        fail!(format!("line {lineno}: dangling imax level ids"));
                    }
                    RawLevel::Other
                } else if let Some(nid) = map.get("param").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) {
                    if (nid as usize) >= names.len() {
                        fail!(format!("line {lineno}: dangling param name {nid}"));
                    }
                    RawLevel::Param(nid)
                } else {
                    fail!(format!("line {lineno}: invalid 'il' payload key"));
                };
                levels.push(lv);
            }
            "ie" => {
                if map.len() != 2 {
                    fail!(format!("line {lineno}: invalid key count on 'ie' record (nanoda_lib#96 guard)"));
                }
                let Some(eid) = map["ie"].as_u64().and_then(|v| u32::try_from(v).ok()) else {
                    fail!(format!("line {lineno}: invalid 'ie' id"));
                };
                if eid as usize != exprs.len() {
                    fail!(format!(
                        "line {lineno}: non-continuous or duplicate 'ie' id {eid} (expected {})",
                        exprs.len()
                    ));
                }
                let ex = if let Some(b) = map.get("bvar").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) {
                    RawExpr::BVar(b)
                } else if let Some(_l) = map.get("sort").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) {
                    RawExpr::Sort
                } else if let Some(c) = map.get("const").and_then(|v| v.as_object()) {
                    let Some(nid) = c.get("name").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) else {
                        fail!(format!("line {lineno}: invalid const.name"));
                    };
                    let us = match parse_u32_arr(c.get("us"), "const.us", lineno) {
                        Ok(u) => u,
                        Err(e) => fail!(e),
                    };
                    RawExpr::Const(nid, us)
                } else if let Some(a) = map.get("app").and_then(|v| v.as_object()) {
                    let (Some(f), Some(arg)) = (
                        a.get("fn").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        a.get("arg").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                    ) else {
                        fail!(format!("line {lineno}: invalid app fields"));
                    };
                    RawExpr::App(f, arg)
                } else if let Some(l) = map.get("lam").and_then(|v| v.as_object()) {
                    let (Some(t), Some(b)) = (
                        l.get("type").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        l.get("body").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                    ) else {
                        fail!(format!("line {lineno}: invalid lam fields"));
                    };
                    RawExpr::Lam(t, b)
                } else if let Some(f) = map.get("forallE").and_then(|v| v.as_object()) {
                    let (Some(t), Some(b)) = (
                        f.get("type").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        f.get("body").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                    ) else {
                        fail!(format!("line {lineno}: invalid forallE fields"));
                    };
                    RawExpr::ForallE(t, b)
                } else if let Some(le) = map.get("letE").and_then(|v| v.as_object()) {
                    let (Some(t), Some(v), Some(b)) = (
                        le.get("type").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        le.get("value").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        le.get("body").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                    ) else {
                        fail!(format!("line {lineno}: invalid letE fields"));
                    };
                    RawExpr::LetE(t, v, b)
                } else if let Some(p) = map.get("proj").and_then(|v| v.as_object()) {
                    let (Some(tn), Some(idx), Some(s)) = (
                        p.get("typeName").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        p.get("idx").and_then(|v| v.as_u64()).and_then(|v| usize::try_from(v).ok()),
                        p.get("struct").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                    ) else {
                        fail!(format!("line {lineno}: invalid proj fields"));
                    };
                    proj_sites.push((eid, tn, idx));
                    RawExpr::Proj(tn, s)
                } else if let Some(md) = map.get("mdata").and_then(|v| v.as_object()) {
                    let Some(inner) = md.get("expr").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) else {
                        fail!(format!("line {lineno}: invalid mdata.expr"));
                    };
                    RawExpr::MData(inner)
                } else if map.contains_key("natVal") || map.contains_key("strVal") {
                    RawExpr::Lit
                } else {
                    fail!(format!("line {lineno}: unsupported 'ie' expr kind"));
                };
                exprs.push(ex);
            }
            "thm" | "def" | "axiom" | "opaque" | "quot" => {
                if map.len() != 1 {
                    fail!(format!(
                        "line {lineno}: extra top-level keys on '{kind}' record (nanoda_lib#96 guard)"
                    ));
                }
                let Some(p) = map[kind].as_object() else {
                    fail!(format!("line {lineno}: '{kind}' payload must be an object"));
                };
                let Some(nid) = p.get("name").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) else {
                    fail!(format!("line {lineno}: missing/invalid name in '{kind}'"));
                };
                let lps = match parse_u32_arr(p.get("levelParams"), "levelParams", lineno) {
                    Ok(u) => u,
                    Err(e) => fail!(e),
                };
                if let Err(e) = register_decl(nid, kind, &lps) {
                    fail!(e);
                }
            }
            "inductive" => {
                if map.len() != 1 {
                    fail!(format!(
                        "line {lineno}: extra top-level keys on 'inductive' record (nanoda_lib#96 guard)"
                    ));
                }
                let Some(blk) = map["inductive"].as_object() else {
                    fail!(format!("line {lineno}: 'inductive' payload must be an object"));
                };
                let Some(types) = blk.get("types").and_then(|v| v.as_array()) else {
                    fail!(format!("line {lineno}: missing inductive.types"));
                };
                let Some(ctors) = blk.get("ctors").and_then(|v| v.as_array()) else {
                    fail!(format!("line {lineno}: missing inductive.ctors"));
                };
                let Some(recs) = blk.get("recs").and_then(|v| v.as_array()) else {
                    fail!(format!("line {lineno}: missing inductive.recs"));
                };
                if types.is_empty() {
                    fail!(format!("line {lineno}: empty inductive.types"));
                }

                let mut block_type_ids: HashSet<u32> = HashSet::new();
                let mut block_ctor_rec_ids: HashSet<u32> = HashSet::new();
                let mut block_all_ids: HashSet<u32> = HashSet::new();
                let mut type_lps: HashMap<u32, Vec<u32>> = HashMap::new();
                let mut type_entries: Vec<(u32, u32, u64)> = Vec::new();

                for t in types {
                    let Some(tobj) = t.as_object() else {
                        fail!(format!("line {lineno}: invalid inductive type entry"));
                    };
                    let (Some(tnid), Some(tty), Some(num_idx)) = (
                        tobj.get("name").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        tobj.get("type").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        tobj.get("numIndices").and_then(|v| v.as_u64()),
                    ) else {
                        fail!(format!("line {lineno}: malformed inductive type fields"));
                    };
                    let lps = match parse_u32_arr(tobj.get("levelParams"), "types.levelParams", lineno) {
                        Ok(u) => u,
                        Err(e) => fail!(e),
                    };
                    if let Err(e) = register_decl(tnid, "inductive", &lps) {
                        fail!(e);
                    }
                    block_type_ids.insert(tnid);
                    block_all_ids.insert(tnid);
                    type_lps.insert(tnid, lps);
                    type_entries.push((tnid, tty, num_idx));
                }

                let mut ctor_entries: Vec<(u32, u32, u32, usize, usize, Vec<u32>)> = Vec::new();
                for c in ctors {
                    let Some(cobj) = c.as_object() else {
                        fail!(format!("line {lineno}: invalid ctor entry"));
                    };
                    let (Some(cnid), Some(ind_nid), Some(cty), Some(nparams), Some(nfields)) = (
                        cobj.get("name").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        cobj.get("induct").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        cobj.get("type").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()),
                        cobj.get("numParams").and_then(|v| v.as_u64()).and_then(|v| usize::try_from(v).ok()),
                        cobj.get("numFields").and_then(|v| v.as_u64()).and_then(|v| usize::try_from(v).ok()),
                    ) else {
                        fail!(format!("line {lineno}: malformed ctor fields"));
                    };
                    let lps = match parse_u32_arr(cobj.get("levelParams"), "ctors.levelParams", lineno) {
                        Ok(u) => u,
                        Err(e) => fail!(e),
                    };
                    if let Err(e) = register_decl(cnid, "ctor", &lps) {
                        fail!(e);
                    }
                    block_ctor_rec_ids.insert(cnid);
                    block_all_ids.insert(cnid);
                    ctor_entries.push((cnid, ind_nid, cty, nparams, nfields, lps));
                }

                for r in recs {
                    let Some(robj) = r.as_object() else {
                        fail!(format!("line {lineno}: invalid rec entry"));
                    };
                    let Some(rnid) = robj.get("name").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok()) else {
                        fail!(format!("line {lineno}: malformed rec.name"));
                    };
                    let lps = match parse_u32_arr(robj.get("levelParams"), "recs.levelParams", lineno) {
                        Ok(u) => u,
                        Err(e) => fail!(e),
                    };
                    if let Err(e) = register_decl(rnid, "rec", &lps) {
                        fail!(e);
                    }
                    block_ctor_rec_ids.insert(rnid);
                    block_all_ids.insert(rnid);
                }

                // #100: inductive types checked before mutual block (cannot reference any name in block)
                for &(tnid, tty, num_idx) in &type_entries {
                    if raw_expr_contains_any_const(&exprs, tty, &block_all_ids) {
                        fail!(format!(
                            "line {lineno}: inductive-inductive mutual reference in type declaration (nanoda_lib#100 guard)"
                        ));
                    }
                    let mut ctors_for_t: Vec<usize> = Vec::new();
                    for &(_, ind_nid, _, _, nfields, _) in &ctor_entries {
                        if ind_nid == tnid {
                            ctors_for_t.push(nfields);
                        }
                    }
                    ind_meta.insert(
                        tnid,
                        RawIndMeta {
                            num_indices: num_idx,
                            ctors_len: ctors_for_t.len(),
                            ctor_num_fields: if ctors_for_t.len() == 1 { ctors_for_t[0] } else { 0 },
                        },
                    );
                }

                // #100 (ctor cannot ref block ctors/recs), #95 (imax 0 u ctor return level), #101 (self-nested)
                for &(_cnid, ind_nid, cty, nparams, _nfields, ref ctor_lps) in &ctor_entries {
                    if raw_expr_contains_any_const(&exprs, cty, &block_ctor_rec_ids) {
                        fail!(format!(
                            "line {lineno}: inductive-inductive constructor references block ctor/rec (nanoda_lib#100 guard)"
                        ));
                    }
                    let Some(ind_lps) = type_lps.get(&ind_nid) else {
                        fail!(format!("line {lineno}: ctor references unknown inductive {ind_nid}"));
                    };
                    if ctor_lps.len() != ind_lps.len() {
                        fail!(format!(
                            "line {lineno}: ctor levelParams arity mismatch (nanoda_lib#95 guard)"
                        ));
                    }
                    // Unwrap forallE/letE/mdata to return type spine
                    let mut cur = match raw_unwrap_mdata(&exprs, cty) {
                        Some(x) => x,
                        None => fail!(format!("line {lineno}: dangling ctor type expr {cty}")),
                    };
                    let mut steps = 0usize;
                    while steps <= exprs.len() {
                        match exprs.get(cur as usize) {
                            Some(RawExpr::ForallE(_, body)) | Some(RawExpr::LetE(_, _, body)) => {
                                cur = match raw_unwrap_mdata(&exprs, *body) {
                                    Some(x) => x,
                                    None => fail!(format!("line {lineno}: dangling ctor body expr")),
                                };
                                steps += 1;
                            }
                            _ => break,
                        }
                    }
                    while let Some(RawExpr::App(f, _)) = exprs.get(cur as usize) {
                        cur = match raw_unwrap_mdata(&exprs, *f) {
                            Some(x) => x,
                            None => fail!(format!("line {lineno}: dangling ctor app fn")),
                        };
                    }
                    match exprs.get(cur as usize) {
                        Some(RawExpr::Const(ret_nid, us)) if *ret_nid == ind_nid => {
                            if us.len() != ctor_lps.len() {
                                fail!(format!(
                                    "line {lineno}: ctor return type level arity mismatch (nanoda_lib#95 guard)"
                                ));
                            }
                            for (&u_lid, &lp_nid) in us.iter().zip(ctor_lps.iter()) {
                                if !raw_level_is_param_matching(&levels, &names, u_lid, lp_nid) {
                                    fail!(format!(
                                        "line {lineno}: ctor return type uses non-parameter level e.g. imax 0 u (nanoda_lib#95 guard)"
                                    ));
                                }
                            }
                        }
                        _ => {
                            fail!(format!(
                                "line {lineno}: ctor return type head does not match inductive (nanoda_lib#95 guard)"
                            ));
                        }
                    }
                    if let Err(e) = check_ctor_self_nested(
                        &exprs,
                        &levels,
                        &names,
                        cty,
                        &block_type_ids,
                        ctor_lps,
                        nparams,
                    ) {
                        fail!(format!("line {lineno}: {e}"));
                    }
                }
            }
            _ => {
                fail!(format!("line {lineno}: unrecognized NDJSON record kind"));
            }
        }
    }

    let meta = mk_meta(
        &lean_ver,
        &exporter,
        &fmt_ver,
        names.len().saturating_sub(1),
        levels.len().saturating_sub(1),
        exprs.len(),
    );

    if !saw_meta {
        return Err((
            meta,
            format!(
                "parse_export_file rejected: missing meta.format.version (expected \"{SUPPORTED_EXPORT_FORMAT_VERSION}\")"
            ),
        ));
    }

    // #102: Fail-closed pre-flight guard for Expr::Proj on indexed 1-ctor / non-structure inductives
    // so wasm32 (`panic = "abort"`) returns structured `ok: false` JSON instead of trapping at tc.rs:499.
    for (eid, tn, idx) in proj_sites {
        match ind_meta.get(&tn) {
            Some(m) if m.ctors_len == 1 && m.num_indices == 0 && idx < m.ctor_num_fields => {}
            Some(m) => {
                return Err((
                    meta,
                    format!(
                        "pre-flight rejected Expr::Proj ie:{eid} (num_indices={}, ctors={}, idx={}, fields={}; nanoda_lib#102 guard)",
                        m.num_indices, m.ctors_len, idx, m.ctor_num_fields
                    ),
                ));
            }
            None => {
                return Err((
                    meta,
                    format!(
                        "pre-flight rejected Expr::Proj ie:{eid} targeting unknown inductive name id {tn} (nanoda_lib#102 guard)"
                    ),
                ));
            }
        }
    }

    Ok(meta)
}

/// The names that the kernel uses to take a literal apart, as far as the file declares them.
#[derive(Default)]
struct LiteralNames<'t> {
    number: Vec<NamePtr<'t>>,
    /// `"a"` stands for `String.ofList [Char.ofNat 97]`.
    string: Vec<NamePtr<'t>>,
}

fn collect_expr_consts<'t, 'p: 't>(
    ctx: &TcCtx<'t, 'p>,
    root: ExprPtr<'t>,
    literals: &LiteralNames<'t>,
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
            Expr::NatLit { .. } => decl_stack.extend(&literals.number),
            Expr::StringLit { .. } => decl_stack.extend(&literals.string),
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
    literals: &LiteralNames<'p>,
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
                    collect_expr_consts(ctx, info.ty, literals, &mut seen_exprs, &mut decl_stack);
                    collect_expr_consts(ctx, *val, literals, &mut seen_exprs, &mut decl_stack);
                }
                Declar::Opaque { info, val } => {
                    cone_opaques += 1;
                    collect_expr_consts(ctx, info.ty, literals, &mut seen_exprs, &mut decl_stack);
                    collect_expr_consts(ctx, *val, literals, &mut seen_exprs, &mut decl_stack);
                }
                Declar::Axiom { info } => {
                    cone_axioms.push(format_canonical_name(ctx, info.name));
                    collect_expr_consts(ctx, info.ty, literals, &mut seen_exprs, &mut decl_stack);
                }
                Declar::Quot { info } => {
                    cone_quots += 1;
                    collect_expr_consts(ctx, info.ty, literals, &mut seen_exprs, &mut decl_stack);
                }
                Declar::Inductive(..) => {
                    collect_expr_consts(ctx, declar.info().ty, literals, &mut seen_exprs, &mut decl_stack);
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
                    collect_expr_consts(ctx, ctor.info.ty, literals, &mut seen_exprs, &mut decl_stack);
                    decl_stack.push(ctor.inductive_name);
                }
                Declar::Recursor(rec) => {
                    collect_expr_consts(ctx, rec.info.ty, literals, &mut seen_exprs, &mut decl_stack);
                    for &ind_name in rec.all_inductives.iter() {
                        decl_stack.push(ind_name);
                    }
                    for rule in rec.rec_rules.iter() {
                        decl_stack.push(rule.ctor_name);
                        collect_expr_consts(ctx, rule.val, literals, &mut seen_exprs, &mut decl_stack);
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
    let mut report = check_file(ndjson, target);
    report.objection = objection(&report);
    report.proves_target = report.objection.is_none();
    report
}

fn check_file(ndjson: &[u8], target: &str) -> VerifyReport {
    // Fail closed BEFORE invoking nanoda_lib::parse_export_file on unsupported export versions
    // (Lean v4.38.0+ format 3.2.0), multi-key lines (#96), prelude Bool spoofs (#17202),
    // imax constructor return mismatches (#95), inductive-inductive blocks (#100),
    // self-nested inductives (#101), and indexed 1-ctor / invalid Expr::Proj (#102) so wasm32
    // (`panic = "abort"`) returns a structured JSON error instead of trapping or hanging.
    let preflight = match preflight_validate_ndjson(ndjson) {
        Ok(m) => m,
        Err((m, msg)) => {
            return VerifyReport {
                ok: false,
                engine: "nanoda_lib 0.4.33 (wasm32)",
                lean_version: m.lean_version,
                exporter: m.exporter,
                format_version: m.format_version,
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
                name_nodes: m.name_nodes,
                level_nodes: m.level_nodes,
                expr_nodes: m.expr_nodes,
                target_name: target.to_string(),
                target_found: false,
                target_type: String::new(),
                target_is_proof: false,
                target_ast_nodes: 0,
                target_cone_decls: 0,
                target_cone_axioms: vec![],
                target_cone_quots: 0,
                target_cone_opaques: 0,
                target_cone_missing: 0,
                skipped_decls: 0,
                error: Some(msg),
                changed_builtins: vec![],
                proves_target: false,
                objection: None,
            };
        }
    };
    let PreflightMeta {
        lean_version,
        exporter,
        format_version,
        name_nodes,
        level_nodes,
        expr_nodes,
    } = preflight;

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
                target_ast_nodes: 0,
                target_cone_decls: 0,
                target_cone_axioms: vec![],
                target_cone_quots: 0,
                target_cone_opaques: 0,
                target_cone_missing: 0,
                skipped_decls: 0,
                error: Some(format!("parse_export_file failed: {e}")),
                changed_builtins: vec![],
                proves_target: false,
                objection: None,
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
    let mut all_axioms_canonical_standard = true;

    let mut target_found = false;
    let mut target_collision = false;
    let mut target_type = String::new();
    let mut target_is_proof = false;
    let mut target_ast_nodes = 0usize;
    let mut target_name_ptr = None;
    let mut literals = LiteralNames::default();

    for (idx, (name_ptr, declar)) in export_file.declars.iter().enumerate() {
        export_file.check_declar(declar);
        if (idx & 31) == 0 || idx + 1 == total {
            report_progress((idx + 1) as u32, total as u32);
        }
        let (d_name, is_target) = export_file.with_ctx(|ctx| {
            let n = declar.info().name;
            (format_canonical_name(ctx, n), name_matches_target(ctx, n, target))
        });
        match d_name.as_str() {
            "Nat" => {
                literals.number.push(*name_ptr);
                literals.string.push(*name_ptr);
            }
            "String" | "String.ofList" | "Char" | "Char.ofNat" | "List.nil" | "List.cons" => literals.string.push(*name_ptr),
            _ => {}
        }
        if is_target {
            target_is_proof = false;
            if target_found {
                target_collision = true;
                target_name_ptr = None;
            } else {
                target_found = true;
                target_name_ptr = Some(*name_ptr);
                target_type = show_statement(&export_file, declar.info().ty);
            }
        }
        match declar {
            Declar::Axiom { info } => {
                axioms.push(d_name.clone());
                let is_std = export_file
                    .with_ctx(|ctx| is_canonical_standard_axiom(&export_file, ctx, info));
                if !is_std {
                    all_axioms_canonical_standard = false;
                }
                if is_target {
                    target_is_proof = false;
                }
            }
            Declar::Theorem { val, .. } => {
                theorems += 1;
                if is_target && !target_collision {
                    target_ast_nodes = export_file.with_ctx(|ctx| count_expr_dag(ctx, *val, 100_000));
                    target_is_proof = export_file.with_tc(EnvLimit::ByName(declar.info().name), |tc| tc.is_proof(*val).0);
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

    let standard_axioms_only = ok && all_axioms_canonical_standard;

    let cone = match (ok, target_name_ptr) {
        (true, Some(root)) => compute_target_cone(&export_file, root, &literals),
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
        target_ast_nodes,
        target_cone_decls: cone.decls,
        target_cone_axioms: cone.axioms,
        target_cone_quots: cone.quots,
        target_cone_opaques: cone.opaques,
        target_cone_missing: cone.missing,
        skipped_decls,
        error,
        changed_builtins: builtins::changed(&export_file),
        proves_target: false,
        objection: None,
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
    fn forged_propext_bearing_cone_reports_axiom_and_rejects_standard_axioms_only() {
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
        // Non-canonical `propext : ∀ p : Prop, p → p` must NEVER pass standard_axioms_only!
        assert!(!report.standard_axioms_only);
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

        let cone = compute_target_cone(&export_file, root_ptr, &LiteralNames::default());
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

    #[test]
    fn single_component_dotted_quot_sound_is_rejected() {
        let b = NdjsonBuilder::new();
        let n_spoof = b.name_str(0, "Quot.sound");
        let n_p = b.name_str(0, "p");
        let sort0 = b.sort(0);
        let b0 = b.bvar(0);
        let false_ty = b.pi(n_p, sort0, b0, "default");
        b.push(json!({
            "axiom": { "name": n_spoof, "levelParams": [], "type": false_ty, "isUnsafe": false }
        }));
        let report = verify_impl(&b.build(), "");
        assert!(report.ok);
        assert!(!report.standard_axioms_only);
        assert_eq!(report.axioms, vec!["«Quot.sound»".to_string()]);
    }

    #[test]
    fn forged_two_component_quot_sound_false_is_rejected() {
        let b = NdjsonBuilder::new();
        let n_quot_sound = b.name_path(&["Quot", "sound"]);
        let n_p = b.name_str(0, "p");
        let sort0 = b.sort(0);
        let b0 = b.bvar(0);
        let false_ty = b.pi(n_p, sort0, b0, "default");
        b.push(json!({
            "axiom": { "name": n_quot_sound, "levelParams": [], "type": false_ty, "isUnsafe": false }
        }));
        let report = verify_impl(&b.build(), "");
        assert!(report.ok);
        assert!(!report.standard_axioms_only);
        assert_eq!(report.axioms, vec!["Quot.sound".to_string()]);
    }

    #[test]
    fn forged_two_component_classical_choice_false_is_rejected() {
        let b = NdjsonBuilder::new();
        let n_choice = b.name_path(&["Classical", "choice"]);
        let n_u = b.name_str(0, "u");
        let n_a = b.name_str(0, "α");
        let lu = b.level_param(n_u);
        let sort_u = b.sort(lu);
        let b0 = b.bvar(0);
        let evil_ty = b.pi(n_a, sort_u, b0, "implicit");
        b.push(json!({
            "axiom": { "name": n_choice, "levelParams": [n_u], "type": evil_ty, "isUnsafe": false }
        }));
        let report = verify_impl(&b.build(), "");
        assert!(report.ok);
        assert!(!report.standard_axioms_only);
        assert_eq!(report.axioms, vec!["Classical.choice".to_string()]);
    }

    #[test]
    fn single_component_dotted_target_spoof_is_rejected() {
        let b = NdjsonBuilder::new();
        let n_spoof_thm = b.name_str(0, "PhysProof.FakeTarget");
        let n_p = b.name_str(0, "p");
        let n_h = b.name_str(0, "h");
        let sort0 = b.sort(0);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let ty = b.pi(n_p, sort0, b.pi(n_h, b0, b1, "default"), "default");
        let val = b.lam(n_p, sort0, b.lam(n_h, b0, b0, "default"), "default");
        b.push(json!({
            "thm": { "name": n_spoof_thm, "levelParams": [], "type": ty, "value": val }
        }));
        let report = verify_impl(&b.build(), "PhysProof.FakeTarget");
        assert!(report.ok);
        assert!(!report.target_found, "single-component dotted name must not match 2-component target");
        assert!(!report.zero_axioms);
    }

    #[test]
    fn format_version_3_2_0_fails_closed_pre_parse_without_abort() {
        let payload = br#"{"meta":{"exporter":{"name":"lean4export","version":"3.2.0"},"format":{"version":"3.2.0"},"lean":{"githash":"v4.38","version":"4.38.0"}}}
{"in":1,"str":{"pre":0,"str":"Foo"}}"#;
        let report = verify_impl(payload, "Foo");
        assert!(!report.ok);
        assert!(!report.standard_axioms_only);
        assert!(!report.zero_axioms);
        assert_eq!(report.format_version, "3.2.0");
        assert!(report.error.as_deref().unwrap_or("").contains("3.2.0"));
    }

    #[test]
    fn forged_nonempty_inductive_with_classical_choice_is_rejected() {
        // Declares Classical.choice with exact syntactic type, but backs `Nonempty` with an
        // unsound zero-field constructor `Nonempty.intro : ∀ {α : Sort u}, Nonempty α`!
        let b = NdjsonBuilder::new();
        let n_u = b.name_str(0, "u");
        let n_ne = b.name_str(0, "Nonempty");
        let n_ne_intro = b.name_str(n_ne, "intro");
        let n_ne_rec = b.name_str(n_ne, "rec");
        let n_choice = b.name_path(&["Classical", "choice"]);
        let n_a = b.name_str(0, "α");
        let n_h = b.name_str(0, "h");
        let n_m = b.name_str(0, "motive");
        let n_t = b.name_str(0, "t");
        let lu = b.level_param(n_u);
        let sort0 = b.sort(0);
        let sort_u = b.sort(lu);
        let b0 = b.bvar(0);
        let b1 = b.bvar(1);
        let b2 = b.bvar(2);
        let c_ne = b.cnst(n_ne, &[lu]);
        let ne_ty = b.pi(n_a, sort_u, sort0, "default");
        // Evil 0-field intro: ∀ {α : Sort u}, Nonempty.{u} α
        let n_v = b.name_str(0, "v");
        let lv = b.level_param(n_v);
        let sort_v = b.sort(lv);
        let evil_intro_ty = b.pi(n_a, sort_u, b.app(c_ne, b0), "implicit");
        let mot_ty = b.pi(n_t, b.app(c_ne, b0), sort_v, "default");
        let rec_ty = b.pi(
            n_a,
            sort_u,
            b.pi(
                n_m,
                mot_ty,
                b.pi(
                    n_h,
                    b.app(b0, b.app(b.cnst(n_ne_intro, &[lu]), b1)),
                    b.pi(n_t, b.app(c_ne, b2), b.app(b2, b0), "default"),
                    "default",
                ),
                "implicit",
            ),
            "implicit",
        );
        let rec_rhs = b.lam(
            n_a,
            sort_u,
            b.lam(n_m, mot_ty, b.lam(n_h, b.app(b0, b.app(b.cnst(n_ne_intro, &[lu]), b1)), b0, "default"), "implicit"),
            "implicit",
        );
        b.push(json!({
            "inductive": {
                "types": [{
                    "name": n_ne, "levelParams": [n_u], "type": ne_ty,
                    "all": [n_ne], "ctors": [n_ne_intro],
                    "isRec": false, "isReflexive": false, "numIndices": 0, "numNested": 0, "numParams": 1, "isUnsafe": false
                }],
                "ctors": [{
                    "name": n_ne_intro, "levelParams": [n_u], "type": evil_intro_ty,
                    "isUnsafe": false, "cidx": 0, "numParams": 1, "numFields": 0, "induct": n_ne
                }],
                "recs": [{
                    "name": n_ne_rec, "levelParams": [n_v, n_u], "type": rec_ty,
                    "isUnsafe": false, "numParams": 1, "numIndices": 0, "numMotives": 1, "numMinors": 1,
                    "all": [n_ne], "k": true,
                    "rules": [{ "ctor": n_ne_intro, "nfields": 0, "rhs": rec_rhs }]
                }]
            }
        }));
        let choice_ty = b.pi(n_a, sort_u, b.pi(n_h, b.app(c_ne, b0), b1, "default"), "implicit");
        b.push(json!({
            "axiom": { "name": n_choice, "levelParams": [n_u], "type": choice_ty, "isUnsafe": false }
        }));
        let report = verify_impl(&b.build(), "");
        assert!(report.ok);
        assert!(!report.standard_axioms_only, "forged 0-field Nonempty must invalidate Classical.choice");
    }

    #[test]
    fn nanoda_96_dual_key_def_and_thm_fails_closed() {
        let payload = concat!(
            r#"{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}"#, "\n",
            r#"{"in":1,"str":{"pre":0,"str":"p"}}"#, "\n",
            r#"{"in":2,"str":{"pre":0,"str":"d"}}"#, "\n",
            r#"{"in":3,"str":{"pre":0,"str":"t"}}"#, "\n",
            r#"{"ie":0,"sort":0}"#, "\n",
            r#"{"ie":1,"bvar":0}"#, "\n",
            r#"{"ie":2,"forallE":{"name":1,"type":0,"body":1,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":3,"lam":{"name":1,"type":0,"body":1,"binderInfo":"default"}}"#, "\n",
            r#"{"def":{"name":2,"levelParams":[],"type":2,"value":3,"hints":"abbrev","safety":"safe"},"thm":{"name":3,"levelParams":[],"type":2,"value":2}}"#, "\n"
        );
        let report = verify_impl(payload.as_bytes(), "t");
        assert!(!report.ok);
        assert!(report.error.as_deref().unwrap_or("").contains("nanoda_lib#96"));
    }

    #[test]
    fn lean4_17202_universe_polymorphic_bool_true_fails_closed() {
        let payload = concat!(
            r#"{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}"#, "\n",
            r#"{"in":1,"str":{"pre":0,"str":"u"}}"#, "\n",
            r#"{"in":2,"str":{"pre":0,"str":"Bool"}}"#, "\n",
            r#"{"in":3,"str":{"pre":2,"str":"true"}}"#, "\n",
            r#"{"il":1,"param":1}"#, "\n",
            r#"{"ie":0,"sort":1}"#, "\n",
            r#"{"inductive":{"types":[{"name":3,"levelParams":[1],"type":0,"all":[3],"ctors":[],"isRec":false,"isReflexive":false,"numIndices":0,"numNested":0,"numParams":0,"isUnsafe":false}],"ctors":[],"recs":[]}}"#, "\n"
        );
        let report = verify_impl(payload.as_bytes(), "");
        assert!(!report.ok);
        assert!(report.error.as_deref().unwrap_or("").contains("lean4#17202"));
    }

    #[test]
    fn nanoda_95_imax_zero_u_ctor_return_fails_closed() {
        let payload = concat!(
            r#"{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}"#, "\n",
            r#"{"in":1,"str":{"pre":0,"str":"u"}}"#, "\n",
            r#"{"in":2,"str":{"pre":0,"str":"Foo"}}"#, "\n",
            r#"{"in":3,"str":{"pre":2,"str":"mk"}}"#, "\n",
            r#"{"in":4,"str":{"pre":0,"str":"α"}}"#, "\n",
            r#"{"il":1,"param":1}"#, "\n",
            r#"{"il":2,"succ":0}"#, "\n",
            r#"{"il":3,"max":[2,1]}"#, "\n",
            r#"{"il":4,"imax":[0,1]}"#, "\n",
            r#"{"ie":0,"sort":1}"#, "\n",
            r#"{"ie":1,"sort":3}"#, "\n",
            r#"{"ie":2,"forallE":{"name":4,"type":0,"body":1,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":3,"bvar":0}"#, "\n",
            r#"{"ie":4,"bvar":1}"#, "\n",
            r#"{"ie":5,"const":{"name":2,"us":[4]}}"#, "\n",
            r#"{"ie":6,"app":{"fn":5,"arg":4}}"#, "\n",
            r#"{"ie":7,"forallE":{"name":4,"type":3,"body":6,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":8,"forallE":{"name":4,"type":0,"body":7,"binderInfo":"default"}}"#, "\n",
            r#"{"inductive":{"types":[{"name":2,"levelParams":[1],"type":2,"all":[2],"ctors":[3],"isRec":false,"isReflexive":false,"numIndices":0,"numNested":0,"numParams":1,"isUnsafe":false}],"ctors":[{"name":3,"induct":2,"cidx":0,"numParams":1,"numFields":1,"levelParams":[1],"type":8,"isUnsafe":false}],"recs":[]}}"#, "\n"
        );
        let report = verify_impl(payload.as_bytes(), "");
        assert!(!report.ok);
        assert!(report.error.as_deref().unwrap_or("").contains("nanoda_lib#95"));
    }

    #[test]
    fn nanoda_100_inductive_inductive_mutual_fails_closed() {
        let payload = concat!(
            r#"{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}"#, "\n",
            r#"{"in":1,"str":{"pre":0,"str":"T"}}"#, "\n",
            r#"{"in":2,"str":{"pre":0,"str":"U"}}"#, "\n",
            r#"{"in":3,"str":{"pre":1,"str":"mk"}}"#, "\n",
            r#"{"in":4,"str":{"pre":2,"str":"mk"}}"#, "\n",
            r#"{"in":5,"str":{"pre":0,"str":"t"}}"#, "\n",
            r#"{"il":1,"succ":0}"#, "\n",
            r#"{"ie":0,"sort":1}"#, "\n",
            r#"{"ie":1,"const":{"name":1,"us":[]}}"#, "\n",
            r#"{"ie":2,"const":{"name":2,"us":[]}}"#, "\n",
            r#"{"ie":3,"const":{"name":3,"us":[]}}"#, "\n",
            r#"{"ie":4,"forallE":{"name":5,"type":1,"body":0,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":5,"app":{"fn":2,"arg":3}}"#, "\n",
            r#"{"inductive":{"types":[{"name":1,"levelParams":[],"type":0,"all":[1,2],"ctors":[3],"isRec":false,"isReflexive":false,"numIndices":0,"numNested":0,"numParams":0,"isUnsafe":false},{"name":2,"levelParams":[],"type":4,"all":[1,2],"ctors":[4],"isRec":false,"isReflexive":false,"numIndices":1,"numNested":0,"numParams":0,"isUnsafe":false}],"ctors":[{"name":3,"induct":1,"cidx":0,"numParams":0,"numFields":0,"levelParams":[],"type":1,"isUnsafe":false},{"name":4,"induct":2,"cidx":0,"numParams":0,"numFields":0,"levelParams":[],"type":5,"isUnsafe":false}],"recs":[]}}"#, "\n"
        );
        let report = verify_impl(payload.as_bytes(), "");
        assert!(!report.ok);
        assert!(report.error.as_deref().unwrap_or("").contains("nanoda_lib#100"));
    }

    #[test]
    fn nanoda_101_self_nested_inductive_fails_closed() {
        let payload = concat!(
            r#"{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}"#, "\n",
            r#"{"in":1,"str":{"pre":0,"str":"Foo"}}"#, "\n",
            r#"{"in":2,"str":{"pre":1,"str":"mk"}}"#, "\n",
            r#"{"in":3,"str":{"pre":0,"str":"α"}}"#, "\n",
            r#"{"il":1,"succ":0}"#, "\n",
            r#"{"ie":0,"sort":1}"#, "\n",
            r#"{"ie":1,"const":{"name":1,"us":[]}}"#, "\n",
            r#"{"ie":2,"forallE":{"name":3,"type":0,"body":0,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":3,"bvar":0}"#, "\n",
            r#"{"ie":4,"bvar":1}"#, "\n",
            r#"{"ie":5,"app":{"fn":1,"arg":3}}"#, "\n",
            r#"{"ie":6,"app":{"fn":1,"arg":5}}"#, "\n",
            r#"{"ie":7,"app":{"fn":1,"arg":4}}"#, "\n",
            r#"{"ie":8,"forallE":{"name":3,"type":6,"body":7,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":9,"forallE":{"name":3,"type":0,"body":8,"binderInfo":"default"}}"#, "\n",
            r#"{"inductive":{"types":[{"name":1,"levelParams":[],"type":2,"all":[1],"ctors":[2],"isRec":true,"isReflexive":false,"numIndices":0,"numNested":1,"numParams":1,"isUnsafe":false}],"ctors":[{"name":2,"induct":1,"cidx":0,"numParams":1,"numFields":1,"levelParams":[],"type":9,"isUnsafe":false}],"recs":[]}}"#, "\n"
        );
        let report = verify_impl(payload.as_bytes(), "");
        assert!(!report.ok);
        assert!(report.error.as_deref().unwrap_or("").contains("nanoda_lib#101"));
    }

    #[test]
    fn nanoda_102_indexed_single_ctor_proj_returns_json_error_without_panic() {
        let payload = concat!(
            r#"{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}"#, "\n",
            r#"{"in":1,"str":{"pre":0,"str":"Nat"}}"#, "\n",
            r#"{"in":2,"str":{"pre":1,"str":"zero"}}"#, "\n",
            r#"{"in":3,"str":{"pre":0,"str":"Idx"}}"#, "\n",
            r#"{"in":4,"str":{"pre":3,"str":"mk"}}"#, "\n",
            r#"{"in":5,"str":{"pre":0,"str":"x"}}"#, "\n",
            r#"{"il":1,"succ":0}"#, "\n",
            r#"{"ie":0,"sort":1}"#, "\n",
            r#"{"ie":1,"const":{"name":1,"us":[]}}"#, "\n",
            r#"{"ie":2,"const":{"name":3,"us":[]}}"#, "\n",
            r#"{"ie":3,"bvar":0}"#, "\n",
            r#"{"ie":4,"forallE":{"name":5,"type":1,"body":0,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":5,"app":{"fn":2,"arg":3}}"#, "\n",
            r#"{"ie":6,"forallE":{"name":5,"type":1,"body":5,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":7,"forallE":{"name":5,"type":1,"body":6,"binderInfo":"default"}}"#, "\n",
            r#"{"ie":8,"proj":{"typeName":3,"idx":0,"struct":3}}"#, "\n",
            r#"{"inductive":{"types":[{"name":1,"levelParams":[],"type":0,"all":[1],"ctors":[2],"isRec":false,"isReflexive":false,"numIndices":0,"numNested":0,"numParams":0,"isUnsafe":false}],"ctors":[{"name":2,"induct":1,"cidx":0,"numParams":0,"numFields":0,"levelParams":[],"type":1,"isUnsafe":false}],"recs":[]}}"#, "\n",
            r#"{"inductive":{"types":[{"name":3,"levelParams":[],"type":4,"all":[3],"ctors":[4],"isRec":false,"isReflexive":false,"numIndices":1,"numNested":0,"numParams":0,"isUnsafe":false}],"ctors":[{"name":4,"induct":3,"cidx":0,"numParams":0,"numFields":2,"levelParams":[],"type":7,"isUnsafe":false}],"recs":[]}}"#, "\n"
        );
        let report = verify_impl(payload.as_bytes(), "");
        assert!(!report.ok);
        assert!(report.error.as_deref().unwrap_or("").contains("nanoda_lib#102"));
    }
}
