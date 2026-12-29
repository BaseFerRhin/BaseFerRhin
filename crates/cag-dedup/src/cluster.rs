//! Regroupement des paires sûres en sites, sous contraintes.
//!
//! Une fermeture transitive naïve enchaîne A=B, B=C, C=D et finit par confondre deux sites éloignés.
//! Ici les liens sont pris du plus fort au plus faible, et une fusion est refusée si elle réunit deux
//! numéros officiels différents, deux notices du CAG, deux points distants de plus de 300 m, ou une paire que
//! l'archéologue a déclarée distincte.
use crate::matching::{Pair, Verdict, FAR};
use crate::sources::Record;
use std::collections::{BTreeSet, HashMap, HashSet};

pub struct Clusters {
    pub groups: Vec<Vec<usize>>,
    /// Liens forts refusés par une contrainte, avec le motif.
    pub refused: Vec<(usize, usize, String)>,
}

pub fn build(records: &[Record], pairs: &[Pair], merged: &HashSet<(String, String)>, split: &HashSet<(String, String)>) -> Clusters {
    let idx: HashMap<&str, usize> = records.iter().enumerate().map(|(i, r)| (r.id.as_str(), i)).collect();
    let key = |p: &Pair| (p.a.clone(), p.b.clone());
    let mut links: Vec<(&Pair, bool)> = pairs
        .iter()
        .filter(|p| !split.contains(&key(p)))
        .map(|p| (p, merged.contains(&key(p))))
        .filter(|(p, human)| *human || matches!(p.verdict, Verdict::Identique | Verdict::Probable))
        .collect();
    links.sort_by(|(p, h), (q, k)| k.cmp(h).then(p.verdict.cmp(&q.verdict)).then(q.score.cmp(&p.score)).then(key(p).cmp(&key(q))));

    let mut of: Vec<usize> = (0..records.len()).collect();
    let mut members: Vec<Vec<usize>> = (0..records.len()).map(|i| vec![i]).collect();
    let mut refused = vec![];
    for (p, human) in links {
        let (i, j) = (idx[p.a.as_str()], idx[p.b.as_str()]);
        let (g, h) = (of[i], of[j]);
        if g == h {
            continue;
        }
        if !human {
            if let Some(why) = conflict(records, &members[g], &members[h], split) {
                refused.push((i, j, why));
                continue;
            }
        }
        let moved = std::mem::take(&mut members[h]);
        moved.iter().for_each(|m| of[*m] = g);
        members[g].extend(moved);
    }
    let mut groups: Vec<Vec<usize>> = members.into_iter().filter(|m| m.len() > 1).collect();
    groups.iter_mut().for_each(|g| g.sort());
    groups.sort();
    Clusters { groups, refused }
}

fn conflict(records: &[Record], g: &[usize], h: &[usize], split: &HashSet<(String, String)>) -> Option<String> {
    let numbers = |v: &[usize]| -> BTreeSet<String> { v.iter().flat_map(|i| records[*i].ea.clone()).collect() };
    let (a, b) = (numbers(g), numbers(h));
    if !a.is_empty() && !b.is_empty() && a.is_disjoint(&b) {
        let list = |s: BTreeSet<String>| s.into_iter().collect::<Vec<_>>().join(", ");
        return Some(format!("numéros officiels différents : {} / {}", list(a), list(b)));
    }
    let notices = |v: &[usize]| v.iter().filter(|i| records[**i].source == "cag67").map(|i| &records[*i].id).cloned().collect::<Vec<_>>();
    let (na, nb) = (notices(g), notices(h));
    if !na.is_empty() && !nb.is_empty() && (a.is_empty() || a.is_disjoint(&b)) {
        return Some(format!("réunirait deux notices séparées par l'auteur du CAG : {} / {}", na.join(", "), nb.join(", ")));
    }
    for i in g {
        for j in h {
            let (r, s) = (&records[*i], &records[*j]);
            let k = if i < j { (r.id.clone(), s.id.clone()) } else { (s.id.clone(), r.id.clone()) };
            if split.contains(&k) {
                return Some(format!("décision humaine : {} et {} sont distincts", k.0, k.1));
            }
            if let (Some(p), Some(q), true) = (r.xy, s.xy, r.xy_precise && s.xy_precise) {
                let d = ((p.0 - q.0).powi(2) + (p.1 - q.1).powi(2)).sqrt();
                if d > FAR {
                    return Some(format!("{} et {} sont à {d:.0} m", r.id, s.id));
                }
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::matching::{compare, Lexicon};
    use crate::text::phases;

    fn rec(id: &str, place: &str, ea: &[&str], xy: Option<(f64, f64)>, dating: &str) -> Record {
        let words = crate::text::place_words(place, &BTreeSet::new());
        Record {
            id: id.into(), source: "proto_alsace", commune: "Test".into(), blocks: ["67001".to_string()].into(), label: place.into(),
            ea: ea.iter().map(|s| s.to_string()).collect(), xy, xy_precise: xy.is_some(), dating: dating.into(), phases: phases(dating),
            kind: String::new(), rows: 1, text: String::new(), page: None, status: String::new(), lead: words.clone(), words, marks: BTreeSet::new(),
        }
    }

    fn run(r: &[Record], split: &[(&str, &str)]) -> (Vec<Pair>, Clusters) {
        let lex = Lexicon::build(r);
        let pairs: Vec<Pair> =
            (0..r.len()).flat_map(|i| (i + 1..r.len()).map(move |j| (i, j))).filter_map(|(i, j)| compare(&r[i], &r[j], &lex, true)).collect();
        let s = split.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect();
        let c = build(r, &pairs, &HashSet::new(), &s);
        (pairs, c)
    }

    #[test]
    fn meme_numero_puis_meme_lieu() {
        let r = [rec("a", "Kirstenfeld", &["67 001 0001"], None, "Ha D"), rec("b", "KIRSTENFELD", &["67 001 0001"], None, ""), rec("c", "Kirstenfeld", &[], None, "Ha D1")];
        let (p, c) = run(&r, &[]);
        assert_eq!(p[0].verdict, Verdict::Identique);
        assert_eq!(c.groups, vec![vec![0, 1, 2]]);
    }

    #[test]
    fn jamais_deux_numeros_dans_un_groupe() {
        // c ressemble à a et à b, qui portent deux numéros différents : c ne doit pas les réunir
        let r = [rec("a", "Kirstenfeld", &["67 001 0001"], None, "Ha D"), rec("b", "Kirstenfeld", &["67 001 0024"], None, "Ha D"), rec("c", "Kirstenfeld", &[], None, "Ha D")];
        let (p, c) = run(&r, &[]);
        assert_eq!(p[0].verdict, Verdict::MemeLieu);
        assert_eq!(c.groups.len(), 1);
        assert_eq!(c.groups[0].len(), 2);
        assert_eq!(c.refused.len(), 1);
    }

    #[test]
    fn distance_et_periode_separent() {
        let r = [rec("a", "Kirstenfeld", &[], Some((0.0, 0.0)), "Ha D"), rec("b", "Kirstenfeld", &[], Some((900.0, 0.0)), "Ha D"), rec("c", "Kirstenfeld", &[], None, "La Tène finale")];
        let (p, _) = run(&r, &[]);
        assert_eq!(p[0].verdict, Verdict::AArbitrer);
        assert_eq!(p[1].verdict, Verdict::MemeLieu);
    }

    #[test]
    fn la_decision_humaine_l_emporte() {
        let r = [rec("a", "Kirstenfeld", &[], None, "Ha D"), rec("b", "Kirstenfeld", &[], None, "Ha D")];
        assert_eq!(run(&r, &[]).1.groups.len(), 1);
        assert!(run(&r, &[("a", "b")]).1.groups.is_empty());
    }
}
