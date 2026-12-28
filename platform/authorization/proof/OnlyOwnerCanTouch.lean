namespace Daneel

abbrev UserId := Nat
abbrev ResId := Nat

structure World where
  owner : ResId → Option UserId

def World.setOwner (w : World) (r : ResId) (o : Option UserId) : World :=
  { owner := fun x => if x = r then o else w.owner x }

inductive OwnStep : UserId → World → World → Prop where
  | create {w : World} (u : UserId) (r : ResId) :
      w.owner r = none → OwnStep u w (w.setOwner r (some u))
  | access {w : World} (u : UserId) (r : ResId) :
      w.owner r = some u → OwnStep u w w
  | delete {w : World} (u : UserId) (r : ResId) :
      w.owner r = some u → OwnStep u w (w.setOwner r none)

theorem others_untouched {u v : UserId} {r : ResId} {w w' : World}
    (hne : u ≠ v) (ho : w.owner r = some v) (s : OwnStep u w w') :
    w'.owner r = some v := by
  cases s with
  | create u r0 h =>
    by_cases hr : r = r0
    · subst hr; simp [ho] at h
    · simp [World.setOwner, hr, ho]
  | access u r0 h => exact ho
  | delete u r0 h =>
    by_cases hr : r = r0
    · subst hr
      simp [ho] at h
      exact absurd h.symm hne
    · simp [World.setOwner, hr, ho]

theorem no_transfer {u v : UserId} {r : ResId} {w w' : World}
    (ho : w.owner r = some v) (s : OwnStep u w w') :
    w'.owner r = some v ∨ (w'.owner r = none ∧ u = v) := by
  cases s with
  | create u r0 h =>
    by_cases hr : r = r0
    · subst hr; simp [ho] at h
    · left; simp [World.setOwner, hr, ho]
  | access u r0 h => left; exact ho
  | delete u r0 h =>
    by_cases hr : r = r0
    · subst hr
      simp [ho] at h
      right
      exact ⟨by simp [World.setOwner], h.symm⟩
    · left; simp [World.setOwner, hr, ho]

end Daneel
