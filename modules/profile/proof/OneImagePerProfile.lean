namespace OneImagePerProfile

abbrev ProfileId := Nat
abbrev ImageId := Nat
abbrev State := ProfileId → Option (List ImageId)

def setProfile (state : State) (id : ProfileId) (images : Option (List ImageId)) : State :=
  fun key => if key = id then images else state key

def hasOneImage (state : State) : Prop :=
  ∀ id images, state id = some images → images.length = 1

inductive Step (state : State) : State → Prop where
  | register (id : ProfileId) (image : ImageId) (fresh : state id = none) :
      Step state (setProfile state id (some [image]))
  | upload (id : ProfileId) (image : ImageId) (registered : ∃ old, state id = some old) :
      Step state (setProfile state id (some [image]))
  | unregister (id : ProfileId) (registered : ∃ old, state id = some old) :
      Step state (setProfile state id none)

theorem one_image_after_step {before after : State}
    (valid : hasOneImage before) (transition : Step before after) : hasOneImage after := by
  intro id images found
  cases transition with
  | register target image fresh =>
      by_cases same : id = target
      · subst id
        simp [setProfile] at found
        subst images
        rfl
      · have oldFound : before id = some images := by
          simpa [setProfile, same] using found
        exact valid id images oldFound
  | upload target image registered =>
      by_cases same : id = target
      · subst id
        simp [setProfile] at found
        subst images
        rfl
      · have oldFound : before id = some images := by
          simpa [setProfile, same] using found
        exact valid id images oldFound
  | unregister target registered =>
      by_cases same : id = target
      · subst id
        simp [setProfile] at found
      · have oldFound : before id = some images := by
          simpa [setProfile, same] using found
        exact valid id images oldFound

end OneImagePerProfile
