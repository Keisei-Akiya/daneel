namespace Daneel

/-- ジョブ状態：待ち／実行中／完了／失敗（ontology/owl.ttl の :ジョブ状態） -/
inductive Status where
  | pending
  | running
  | done
  | failed
  deriving DecidableEq, Repr

/-- 進み具合。完了と失敗は同じ終点の段 -/
def Status.rank : Status → Nat
  | .pending => 0
  | .running => 1
  | .done => 2
  | .failed => 2

/-- ジョブは状態を 1 つ持ち、成果物（画像 URL）を持つことがある -/
structure Job where
  status : Status
  artifact : Option String

/-- 法則1の主張：成果物を持つなら、状態は完了 -/
def Job.Valid (j : Job) : Prop :=
  j.artifact.isSome → j.status = .done

/-- 許される状態の動き（これ以外は起きない） -/
inductive Step : Job → Job → Prop where
  | start {j : Job} :
      j.status = .pending → Step j { j with status := .running }
  | finish {j : Job} (url : String) :
      j.status = .running → Step j { status := .done, artifact := some url }
  | fail {j : Job} :
      j.status = .running → Step j { j with status := .failed }

/-- 新規ジョブは待ちで、成果物なし -/
def Job.new : Job := { status := .pending, artifact := none }

/-- 法則0：新規ジョブは法則1を満たす -/
theorem new_valid : Job.new.Valid := by
  intro h
  simp [Job.new] at h

/-- 法則1：どの動きをしても「成果物を持つのは完了だけ」が保たれる -/
theorem step_preserves_valid {j j' : Job} (hv : j.Valid) (s : Step j j') :
    j'.Valid := by
  cases s with
  | start hs =>
    intro ha
    exact absurd (hv ha) (by simp [hs])
  | finish url hs =>
    intro _
    rfl
  | fail hs =>
    intro ha
    exact absurd (hv ha) (by simp [hs])

/-- 法則2：動くたびに状態は先へ進む（戻らない） -/
theorem step_advances {j j' : Job} (s : Step j j') :
    j.status.rank < j'.status.rank := by
  cases s with
  | start hs => simp [hs, Status.rank]
  | finish url hs => simp [hs, Status.rank]
  | fail hs => simp [hs, Status.rank]

/-- 法則3：完了・失敗からは、どこへも動かない -/
theorem terminal_is_final {j j' : Job}
    (h : j.status = .done ∨ j.status = .failed) : ¬ Step j j' := by
  intro s
  cases s with
  | start hs => rcases h with h | h <;> simp [hs] at h
  | finish url hs => rcases h with h | h <;> simp [hs] at h
  | fail hs => rcases h with h | h <;> simp [hs] at h

end Daneel
