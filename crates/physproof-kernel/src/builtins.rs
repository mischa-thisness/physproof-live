//! Do the names that the kernel knows by heart mean what they mean in Lean?
//!
//! `nanoda_lib`, like Lean's own kernel, does not look at the definition of `Nat.add` when it adds
//! two numbers. It adds them itself, because of the *name*. The same holds for 13 more functions on
//! `Nat`, and number and string literals belong to `Nat` and `String` by name. So a file that
//! defines `Nat.add n m := 0` proves `False` without a single axiom, and the kernel accepts every
//! declaration in it.
//!
//! Therefore each name in the kernel's list (`NameCache` in `nanoda_lib`), if a file declares it, has
//! to be defined as in Lean's library, even if the file leaves out the rest: `Nat.succ` proves `False`
//! without `Nat`, too. The exceptions are `Quot` with its functions, which the kernel checks itself,
//! and `eagerReduce`, which only changes the order of evaluation.
//!
//! Definitions are compared by a SHA-256 digest of all they rest on, down to the inductive types.
//! It leaves out what cannot change their meaning: names of bound variables and universe
//! parameters, binder kinds, unfolding hints, and the proofs (not the statements) of theorems.

use super::sha256::{sha256, Digest};
use nanoda_lib::env::Declar;
use nanoda_lib::expr::Expr;
use nanoda_lib::level::Level;
use nanoda_lib::name::Name;
use nanoda_lib::util::{ExportFile, ExprPtr, LevelPtr, NamePtr, TcCtx};
use serde::Serialize;
use std::collections::{HashMap, HashSet};

/// Each name with the digest of its definition in Lean v4.37.0. The test that reads
/// `tests/fixtures/lean_builtins.ndjson.gz` says how to renew them for another version.
const STANDARD: [(&str, &str); 26] = [
    ("Nat", "1d84587d160ee354b976cb78861cccf3c4362bc2c11dc7362348a5f89663159e"),
    ("Nat.zero", "60177276ca71ad7c86ccfdace8e78001b56e7f5a598ffef9e85147fc23f98e9c"),
    ("Nat.succ", "2575bd94ec9248d88bafeceac86fe79e1aaaf55d6459d189de4332c1d1ad22a2"),
    ("Nat.add", "f2fc09f3479c29c0463e723cf5caef93fa70bbedca15eb358a5fbfb649c32180"),
    ("Nat.sub", "5458c930f3b7af303186e80269c1165fb4869944bd4f449c353216d72d837a32"),
    ("Nat.mul", "302e25de068b2f729efccb21d151780eb849736e6d7ff634bf4e2bb469bb479d"),
    ("Nat.pow", "d3db81a1241f7475f4a3f22ec964049d538c164fdcdae8f5dc35333f046b6925"),
    ("Nat.div", "77f38cb79dddee342f942aa9c8e53f742aa258210b2121fa8928c92f83acbc5f"),
    ("Nat.mod", "e02997a1500ec59eac08e1adeb7cebba8224112e783dbce67af7dcca1ec1666e"),
    ("Nat.gcd", "4f738f45dce5ba4099052ac55f56b2bec49f8a26c0c61b40b8908e374237a030"),
    ("Nat.beq", "7126a262344a84c4122304eb393479cc76c88b63fc1a7414bd7f8b7381f69d14"),
    ("Nat.ble", "4357e27d87472e1017c603b5e566773ba29325bc6dca7ebb2071abee8b314c5b"),
    ("Nat.land", "9910a7c18f9cf3e95a0e5b1ade86bc3786ad0b0556343994ab7066fba96a3e1f"),
    ("Nat.lor", "b3859d2360813f78e6497ba5e7ac8832ae9a90af0e9a08bf273f1d16099b52c1"),
    ("Nat.xor", "feff9f55fb04d6c4e1aeeb732073f33c03099a36e0b9852178cec49d22d761e5"),
    ("Nat.shiftLeft", "5851594e53a8df6d93decdb99beb425bb082bc22685f3ccd90e045880474e466"),
    ("Nat.shiftRight", "0cc38285532dbdf7b5c398543a2a191323d8b5fb8ba48e9c72159c0ff5dda009"),
    ("String", "ffb3769a19e24603b3ae59014ad400033fa8d384cbf8741708d6f66ee688c1bd"),
    ("String.ofList", "5a8d4611986e465134a5498c2928a20af288e8fb13e99c4665980fbd71bb329d"),
    ("Char", "13c6abb2572a8e6b67c2e6d3bf01fd2c33e2df20b97470bf5a1d64ba64aa6ad6"),
    ("Char.ofNat", "520d7352bccf532c3707549a515a05158500659bd0ae45c52a92493deff4da93"),
    ("List", "513efb9b956135c70ff28dd499fa6836add97b60ce08a5ec02f3f498385a6372"),
    ("List.nil", "8648adcc0c6ae25068e23468b7d105e0f3f3e856c8ca1f79a8548c66ca154e37"),
    ("List.cons", "12536c013c3b6ad53ff253650d410d7fa7f1b1a5d68dac167f2e8d20907177ae"),
    ("Bool.true", "56da10706bd5ee65d7b110804a067201ff38e5fe9cc785609f85f790f00d2406"),
    ("Bool.false", "c2206a4220d25be3b9315032da73476727c45924502d5b9f0e0b67d3b5b7f8a8"),
];

/// One of these names, as a file defines it.
#[derive(Debug, Serialize)]
pub struct Builtin {
    pub name: &'static str,
    /// In hexadecimal. Empty if the definition rests on something that is not declared before it.
    digest: String,
}

/// The names above that the file declares, but not as Lean does.
pub fn changed(export: &ExportFile<'_>) -> Vec<Builtin> {
    let mut found = declared(export);
    found.retain(|b| !STANDARD.contains(&(b.name, &b.digest)));
    found
}

fn declared(export: &ExportFile<'_>) -> Vec<Builtin> {
    export.with_ctx(|ctx| {
        let mut found: Vec<(&str, NamePtr<'_>)> = Vec::new();
        for &name in export.declars.keys() {
            found.extend(STANDARD.iter().filter(|(n, _)| is_called(ctx, name, n)).map(|(n, _)| (*n, name)));
        }
        let mut digests = Digests { export, ctx, known: HashMap::new() };
        let sizes = digests.records_below(found.iter().map(|(_, name)| *name).collect());
        for (start, size) in sizes.into_iter().enumerate().filter(|(_, size)| *size > 0) {
            digests.add_record(start, size);
        }
        let hex = |d: &Digest| d.iter().map(|b| format!("{b:02x}")).collect();
        found.iter().map(|(n, name)| Builtin { name: n, digest: digests.known.get(name).map(hex).unwrap_or_default() }).collect()
    })
}

fn is_called<'t, 'p: 't>(ctx: &TcCtx<'t, 'p>, mut name: NamePtr<'t>, dotted: &str) -> bool {
    for part in dotted.rsplit('.') {
        match ctx.read_name(name) {
            Name::Str(prefix, s, _) if ctx.read_string(s).as_ref() == part => name = prefix,
            _ => return false,
        }
    }
    matches!(ctx.read_name(name), Name::Anon)
}

/// The terms of a declaration that say what it means. The proof of a theorem does not.
fn terms<'t>(declar: &Declar<'t>) -> Vec<ExprPtr<'t>> {
    let mut out = vec![declar.info().ty];
    match declar {
        Declar::Definition { val, .. } | Declar::Opaque { val, .. } => out.push(*val),
        Declar::Recursor(r) => out.extend(r.rec_rules.iter().map(|rule| rule.val)),
        _ => {}
    }
    out
}

fn subterms<'t>(e: Expr<'t>) -> Vec<ExprPtr<'t>> {
    match e {
        Expr::App { fun, arg, .. } => vec![fun, arg],
        Expr::Lambda { binder_type, body, .. } | Expr::Pi { binder_type, body, .. } => vec![binder_type, body],
        Expr::Let { binder_type, val, body, .. } => vec![binder_type, val, body],
        Expr::Proj { structure, .. } => vec![structure],
        _ => vec![],
    }
}

/// What is hashed: a tag and fields, each with its length in front, so that different contents
/// never give the same bytes.
struct Fields(Vec<u8>);

impl Fields {
    fn new(tag: &str) -> Self {
        Self(Vec::new()).with(tag.as_bytes())
    }

    fn with(mut self, field: &[u8]) -> Self {
        self.0.extend((field.len() as u64).to_le_bytes());
        self.0.extend(field);
        self
    }

    fn number(self, n: usize) -> Self {
        self.with(&(n as u64).to_le_bytes())
    }

    fn digest(self) -> Digest {
        sha256(&self.0)
    }
}

struct Digests<'e, 't, 'p> {
    export: &'e ExportFile<'t>,
    ctx: &'e TcCtx<'t, 'p>,
    known: HashMap<NamePtr<'t>, Digest>,
}

impl<'e, 't, 'p: 't> Digests<'e, 't, 'p> {
    /// Position and size of the record that declares a name. An inductive type shares its record
    /// with its constructors and recursors.
    fn record(&self, name: NamePtr<'t>) -> Option<(usize, usize)> {
        let inductive = match self.export.declars.get(&name)? {
            Declar::Inductive(_) => name,
            Declar::Constructor(c) => c.inductive_name,
            Declar::Recursor(r) => *r.all_inductives.first()?,
            _ => return Some((self.export.declars.get_index_of(&name)?, 1)),
        };
        self.export.mutual_block_sizes.get(&inductive).copied()
    }

    fn members(&self, start: usize, size: usize) -> impl Iterator<Item = (NamePtr<'t>, &'e Declar<'t>)> {
        let declars = &self.export.declars;
        (start..start + size).filter_map(move |i| declars.get_index(i)).map(|(name, declar)| (*name, declar))
    }

    /// Finds everything that these names rest on. For each position in the file: the size of the
    /// record that starts there, or 0 if it is not needed.
    fn records_below(&self, mut names: Vec<NamePtr<'t>>) -> Vec<usize> {
        let mut sizes = vec![0; self.export.declars.len()];
        let mut seen: HashSet<ExprPtr<'t>> = HashSet::new();
        while let Some(name) = names.pop() {
            let Some((start, size)) = self.record(name) else { continue };
            if sizes[start] > 0 {
                continue;
            }
            sizes[start] = size;
            let mut todo: Vec<_> = self.members(start, size).flat_map(|(_, declar)| terms(declar)).collect();
            while let Some(e) = todo.pop() {
                if seen.insert(e) {
                    let e = self.ctx.read_expr(e);
                    if let Expr::Const { name, .. } | Expr::Proj { ty_name: name, .. } = e {
                        names.push(name);
                    }
                    todo.extend(subterms(e));
                }
            }
        }
        sizes
    }

    /// Adds the digests of one record, if everything it rests on has been declared before.
    fn add_record(&mut self, start: usize, size: usize) {
        let names: Vec<_> = self.members(start, size).map(|(name, _)| name).collect();
        let own = if size > 1 { &names[..] } else { &[] }; // only an inductive type may mention itself
        let mut record = Fields::new("record");
        for (_, declar) in self.members(start, size) {
            let Some(digest) = self.declaration(declar, own) else { return };
            record = record.with(&digest);
        }
        let record = record.digest();
        for name in names {
            let digest = Fields::new("member").with(&record).with(&self.name(name)).digest();
            self.known.insert(name, digest);
        }
    }

    fn declaration(&self, declar: &Declar<'t>, own: &[NamePtr<'t>]) -> Option<Digest> {
        let mut out = match declar {
            Declar::Axiom { .. } => Fields::new("axiom"),
            Declar::Quot { .. } => Fields::new("quot"),
            Declar::Theorem { .. } => Fields::new("theorem"),
            Declar::Definition { .. } => Fields::new("definition"),
            Declar::Opaque { .. } => Fields::new("opaque"),
            Declar::Inductive(_) => Fields::new("inductive"),
            Declar::Constructor(c) => Fields::new("constructor")
                .with(&self.name(c.inductive_name))
                .number(c.ctor_idx.into())
                .number(c.num_params.into())
                .number(c.num_fields.into()),
            Declar::Recursor(r) => {
                let mut out = Fields::new("recursor")
                    .number(r.num_params.into())
                    .number(r.num_indices.into())
                    .number(r.num_motives.into())
                    .number(r.num_minors.into())
                    .number(r.is_k.into())
                    .number(r.all_inductives.len());
                for &name in r.all_inductives.iter() {
                    out = out.with(&self.name(name));
                }
                for rule in r.rec_rules.iter() {
                    out = out.with(&self.name(rule.ctor_name)).number(rule.ctor_telescope_size_wo_params.into());
                }
                out
            }
        };
        let info = declar.info();
        let parameters = self.ctx.read_levels(info.uparams);
        out = out.with(&self.name(info.name)).number(parameters.len());
        for term in terms(declar) {
            out = out.with(&self.term(term, own, &parameters)?);
        }
        Some(out.digest())
    }

    /// Subterms first, without recursion, because terms can be very deep.
    fn term(&self, root: ExprPtr<'t>, own: &[NamePtr<'t>], parameters: &[LevelPtr<'t>]) -> Option<Digest> {
        let constant = |name| match self.known.get(&name) {
            Some(digest) => Some(*digest),
            None => own.contains(&name).then(|| self.name(name)),
        };
        let mut done: HashMap<ExprPtr<'t>, Digest> = HashMap::new();
        let mut todo = vec![root];
        while let Some(&e) = todo.last() {
            let node = self.ctx.read_expr(e);
            let parts = subterms(node);
            let open = todo.len();
            todo.extend(parts.iter().filter(|part| !done.contains_key(part)));
            if todo.len() > open {
                continue;
            }
            let mut out = match node {
                Expr::Var { dbj_idx, .. } => Fields::new("variable").number(dbj_idx.into()),
                Expr::Sort { level, .. } => Fields::new("sort").with(&self.level(level, parameters)?),
                Expr::Const { name, levels, .. } => {
                    let mut out = Fields::new("constant").with(&constant(name)?);
                    for &level in self.ctx.read_levels(levels).iter() {
                        out = out.with(&self.level(level, parameters)?);
                    }
                    out
                }
                Expr::App { .. } => Fields::new("application"),
                Expr::Lambda { .. } => Fields::new("function"),
                Expr::Pi { .. } => Fields::new("product"),
                Expr::Let { .. } => Fields::new("let"),
                Expr::Proj { ty_name, idx, .. } => Fields::new("projection").with(&constant(ty_name)?).number(idx),
                Expr::NatLit { ptr, .. } => Fields::new("number").with(&self.ctx.read_bignum(ptr)?.to_bytes_le()),
                Expr::StringLit { ptr, .. } => Fields::new("string").with(self.ctx.read_string(ptr).as_bytes()),
                Expr::Local { .. } => return None,
            };
            for part in &parts {
                out = out.with(&done[part]);
            }
            done.insert(e, out.digest());
            todo.pop();
        }
        done.remove(&root)
    }

    /// The kernel recurses into levels as well, and has accepted them by now.
    fn level(&self, level: LevelPtr<'t>, parameters: &[LevelPtr<'t>]) -> Option<Digest> {
        let out = match self.ctx.read_level(level) {
            Level::Zero => Fields::new("zero"),
            Level::Succ(l, _) => Fields::new("succ").with(&self.level(l, parameters)?),
            Level::Max(l, r, _) => {
                Fields::new("max").with(&self.level(l, parameters)?).with(&self.level(r, parameters)?)
            }
            Level::IMax(l, r, _) => {
                Fields::new("imax").with(&self.level(l, parameters)?).with(&self.level(r, parameters)?)
            }
            Level::Param(..) => Fields::new("parameter").number(parameters.iter().position(|p| *p == level)?),
        };
        Some(out.digest())
    }

    fn name(&self, mut name: NamePtr<'t>) -> Digest {
        let mut out = Fields::new("name");
        loop {
            (out, name) = match self.ctx.read_name(name) {
                Name::Anon => return out.digest(),
                Name::Str(prefix, s, _) => (out.with(b"s").with(self.ctx.read_string(s).as_bytes()), prefix),
                Name::Num(prefix, n, _) => (out.with(b"n").with(&n.to_le_bytes()), prefix),
            };
        }
    }
}
