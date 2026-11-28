"use client";
// Affectation superviseur → tuteurs depuis l'onglet « Classes » de la base de
// l'année (Superviseur proposé → Enseignant proposé, comptes retrouvés par
// téléphone). Aperçu d'abord, enregistrement sur confirmation. Le fichier est
// lu par le serveur puis jeté : il n'est stocké nulle part.
import { useRef, useState } from "react";
import { superviseursApi } from "@/lib/api";
import { errorDetail } from "@/lib/notify";

type Affecte = { superviseur: string; telephone: string; tuteurs: string[]; avant: number; apres: number };
type Resultat = {
  dry_run: boolean; remplacer: boolean; lignes: number;
  affectes: Affecte[]; inchanges: Affecte[];
  superviseurs_introuvables: { nom: string; telephone: string; ecole: string; nb_tuteurs: number }[];
  tuteurs_introuvables: { nom: string; telephone: string; ecole: string; superviseur: string }[];
  deja_suivis_ailleurs: { tuteur: string; superviseur_actuel: string; superviseur_fichier: string }[];
  classes_incompletes: { classe: string; ecole: string }[];
};

export default function ImportAffectationsSuperviseurs({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [remplacer, setRemplacer] = useState(false);
  const [apercu, setApercu] = useState<Resultat | null>(null);
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const envoyer = async (f: File, dryRun: boolean, rempl: boolean) => {
    setBusy(true); setErreur(null);
    try {
      const { data } = await superviseursApi.importAffectations(f, dryRun, rempl);
      if (dryRun) setApercu(data);
      else { setResultat(data); onDone(); }
    } catch (e) {
      setErreur(errorDetail(e) ?? "Import impossible. Aucune affectation n'a été modifiée.");
    } finally {
      setBusy(false);
    }
  };

  const choisirFichier = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setFichier(f); setApercu(null); setResultat(null);
    envoyer(f, true, remplacer);
  };

  const changerMode = (v: boolean) => {
    setRemplacer(v);
    if (fichier && !resultat) envoyer(fichier, true, v);   // l'aperçu suit le mode choisi
  };

  const r = resultat ?? apercu;

  const Bloc = ({ titre, n, ton, children }: { titre: string; n: number; ton: string; children: React.ReactNode }) =>
    n === 0 ? null : (
      <div className="mb-3">
        <p className={`text-xs font-semibold mb-1 ${ton}`}>{titre} ({n})</p>
        {children}
      </div>
    );

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
      <div className="bg-surface rounded-2xl shadow-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between mb-2">
          <h2 className="text-base font-bold text-tx">Importer les affectations superviseurs → tuteurs</h2>
          <button onClick={onClose} className="text-tx-muted hover:text-tx text-lg leading-none" aria-label="Fermer">×</button>
        </div>
        <p className="text-sm text-tx-muted mb-4">
          Choisissez la base de l&apos;année (fichier « Base_acteurs_eleves… ») : seul l&apos;onglet « Classes » est lu
          (Superviseur proposé → Enseignant proposé). Les comptes sont retrouvés par numéro de téléphone.
          Rien n&apos;est modifié avant votre confirmation, et le fichier n&apos;est pas conservé.
        </p>

        <div className="flex flex-wrap items-center gap-4 mb-4">
          <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={choisirFichier} />
          <button onClick={() => fileRef.current?.click()} disabled={busy}
            className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-tx hover:bg-surface-alt disabled:opacity-50">
            {busy && !apercu ? "Analyse…" : fichier ? `Fichier : ${fichier.name} (changer)` : "Choisir le fichier Excel"}
          </button>
          <label className="flex items-center gap-2 text-sm text-tx">
            <input type="checkbox" checked={remplacer} disabled={busy || !!resultat} onChange={e => changerMode(e.target.checked)} />
            Remplacer les affectations existantes
          </label>
        </div>
        <p className="text-xs text-tx-muted -mt-2 mb-4">
          {remplacer
            ? "Chaque superviseur du fichier gardera uniquement les tuteurs du fichier."
            : "Les tuteurs du fichier s'ajoutent à ceux déjà affectés (rien n'est retiré)."}
        </p>

        {erreur && <div className="mb-4 px-3 py-2 bg-danger-soft border border-danger/20 rounded-xl text-sm text-danger">{erreur}</div>}

        {r && (
          <div className="bg-bg rounded-xl p-4 mb-4">
            <p className="text-sm font-semibold text-tx mb-3">
              {resultat ? "Affectations enregistrées" : "Aperçu — rien n'est encore enregistré"} · {r.lignes} classe(s) lue(s)
            </p>
            <Bloc titre={resultat ? "Superviseurs mis à jour" : "Superviseurs à mettre à jour"} n={r.affectes.length} ton="text-success">
              {r.affectes.map(a => (
                <p key={a.telephone} className="text-xs text-tx mb-0.5">
                  <strong>{a.superviseur}</strong> · {a.avant} → {a.apres} tuteur(s) : {a.tuteurs.join(", ")}
                </p>
              ))}
            </Bloc>
            <Bloc titre="Déjà à jour" n={r.inchanges.length} ton="text-tx-muted">
              {r.inchanges.map(a => <p key={a.telephone} className="text-xs text-tx-muted mb-0.5">{a.superviseur} · {a.apres} tuteur(s)</p>)}
            </Bloc>
            <Bloc titre="Superviseurs sans compte (numéro introuvable)" n={r.superviseurs_introuvables.length} ton="text-warn">
              {r.superviseurs_introuvables.map(s => (
                <p key={s.telephone} className="text-xs text-tx mb-0.5"><strong>{s.nom}</strong> · {s.telephone} · {s.ecole} · {s.nb_tuteurs} tuteur(s)</p>
              ))}
            </Bloc>
            <Bloc titre="Tuteurs sans compte (numéro introuvable)" n={r.tuteurs_introuvables.length} ton="text-warn">
              {r.tuteurs_introuvables.map(t => (
                <p key={t.telephone} className="text-xs text-tx mb-0.5"><strong>{t.nom}</strong> · {t.telephone} · {t.ecole} · superviseur : {t.superviseur}</p>
              ))}
            </Bloc>
            <Bloc titre="Tuteurs déjà suivis par un autre superviseur" n={r.deja_suivis_ailleurs.length} ton="text-warn">
              {r.deja_suivis_ailleurs.map((d, i) => (
                <p key={i} className="text-xs text-tx mb-0.5"><strong>{d.tuteur}</strong> · actuel : {d.superviseur_actuel} · fichier : {d.superviseur_fichier}</p>
              ))}
            </Bloc>
            <Bloc titre="Classes incomplètes (tuteur ou superviseur manquant)" n={r.classes_incompletes.length} ton="text-tx-muted">
              {r.classes_incompletes.map(c => <p key={c.classe} className="text-xs text-tx-muted mb-0.5">Classe {c.classe} · {c.ecole}</p>)}
            </Bloc>
            {r.affectes.length === 0 && r.inchanges.length === 0 && (
              <p className="text-xs text-tx-muted">Aucun superviseur du fichier n&apos;a été retrouvé : vérifiez que les comptes existent avec les mêmes numéros.</p>
            )}
          </div>
        )}

        <div className="flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2.5 rounded-xl border border-border text-sm text-tx-muted font-medium hover:bg-surface-alt">
            {resultat ? "Fermer" : "Annuler"}
          </button>
          {apercu && !resultat && (
            <button onClick={() => fichier && envoyer(fichier, false, remplacer)} disabled={busy || apercu.affectes.length === 0}
              className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold disabled:opacity-50">
              {busy ? "Enregistrement…" : `Affecter ${apercu.affectes.length} superviseur(s)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
