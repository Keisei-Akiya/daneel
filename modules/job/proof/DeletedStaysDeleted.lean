namespace DaneelDeletion

inductive Status where
  | pending
  | running
  | done
  | failed
  deriving DecidableEq

structure Job where
  status : Status
  record : Bool

inductive Step : Job → Job → Prop where
  | start {j : Job} : j.status = .pending → Step j { j with status := .running }
  | save {j : Job} : j.status = .running → Step j { j with record := true }
  | finish {j : Job} : j.status = .running → j.record = true → Step j { j with status := .done }
  | fail {j : Job} : j.status = .running → Step j { j with status := .failed }
  | delete {j : Job} : j.status = .done → Step j { j with record := false }

inductive Steps : Job → Job → Prop where
  | refl (j : Job) : Steps j j
  | tail {a b c : Job} : Steps a b → Step b c → Steps a c

def Job.Deleted (j : Job) : Prop := j.status = .done ∧ j.record = false

theorem step_keeps_deleted {j j' : Job} (h : j.Deleted) (s : Step j j') : j'.Deleted := by
  obtain ⟨hs, hr⟩ := h
  cases s with
  | start h => simp [hs] at h
  | save h => simp [hs] at h
  | finish h _ => simp [hs] at h
  | fail h => simp [hs] at h
  | delete _ => exact ⟨hs, rfl⟩

theorem deleted_stays_deleted {j j' : Job} (h : j.Deleted) (s : Steps j j') : j'.Deleted := by
  induction s with
  | refl => exact h
  | tail _ step ih => exact step_keeps_deleted ih step

end DaneelDeletion
