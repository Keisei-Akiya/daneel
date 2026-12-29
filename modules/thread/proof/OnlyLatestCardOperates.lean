namespace OnlyLatestCardOperates

abbrev Card := Nat

inductive Event where
  | operate (origin : Nat) (card : Card)
  | fill (origin : Nat) (card : Card)
  | result (origin : Nat) (card : Card)

def step (cards : List Card) : Event → List Card
  | .operate origin card =>
      if origin + 1 = cards.length then cards ++ [card] else cards
  | .fill origin card =>
      if origin + 1 = cards.length then cards.set origin card else cards
  | .result origin card =>
      if origin < cards.length then
        cards.take (origin + 1) ++ card :: cards.drop (origin + 1)
      else cards

theorem upper_card_cannot_operate (cards : List Card) (origin : Nat) (card : Card)
    (upper : origin + 1 ≠ cards.length) :
    step cards (.operate origin card) = cards ∧ step cards (.fill origin card) = cards := by
  simp [step, upper]

theorem upper_cards_are_kept (cards : List Card) (event : Event) :
    cards.dropLast.Sublist (step cards event) := by
  have dropped : cards.dropLast.Sublist cards := List.dropLast_sublist cards
  cases event with
  | operate origin card =>
      simp only [step]
      split
      · exact dropped.trans (List.sublist_append_left cards [card])
      · exact dropped
  | fill origin card =>
      simp only [step]
      split
      · rename_i latest
        have kept : (cards.set origin card).take origin = cards.dropLast := by
          rw [List.take_set_of_le (Nat.le_refl origin), List.dropLast_eq_take]
          congr 1
          omega
        rw [← kept]
        exact List.take_sublist _ _
      · exact dropped
  | result origin card =>
      simp only [step]
      split
      · have inserted :
            (cards.take (origin + 1) ++ cards.drop (origin + 1)).Sublist
              (cards.take (origin + 1) ++ card :: cards.drop (origin + 1)) :=
          (List.sublist_cons_self card _).append_left _
        rw [List.take_append_drop] at inserted
        exact dropped.trans inserted
      · exact dropped

theorem late_result_is_recorded (cards : List Card) (origin : Nat) (card : Card)
    (known : origin < cards.length) : card ∈ step cards (.result origin card) := by
  simp [step, known]

theorem late_result_keeps_latest_card (cards : List Card) (origin : Nat) (card : Card)
    (upper : origin + 1 < cards.length) :
    (step cards (.result origin card)).getLast? = cards.getLast? := by
  have known : origin < cards.length := by omega
  have rest : cards.drop (origin + 1) ≠ [] := by
    simp [List.drop_eq_nil_iff]
    omega
  obtain found | ⟨init, last, tail⟩ := List.eq_nil_or_concat (cards.drop (origin + 1))
  · exact absurd found rest
  have before : cards = cards.take (origin + 1) ++ init ++ [last] := by
    rw [List.append_assoc, ← List.concat_eq_append, ← tail, List.take_append_drop]
  have after :
      step cards (.result origin card) = cards.take (origin + 1) ++ card :: init ++ [last] := by
    simp [step, known, tail]
  rw [after]
  conv => rhs; rw [before]
  rw [List.getLast?_concat, List.getLast?_concat]

end OnlyLatestCardOperates
