import unittest

from app.core.recipe import RecipeError, plan

ok = {
    "nodes": [{"id": "a", "type": "text_to_image", "inputs": {"prompt": "cat"}}],
    "output": {"node": "a", "output": "image"},
}


class T(unittest.TestCase):
    def test_ok(self):
        self.assertEqual(plan(ok)["prompt"], "cat")

    def test_disallowed(self):
        bad = {**ok, "nodes": [{"id": "a", "type": "shell", "inputs": {}}]}
        with self.assertRaises(RecipeError):
            plan(bad)

    def test_bad_numbers(self):
        def check(kv):
            node = {"id": "a", "type": "text_to_image", "inputs": {"prompt": "cat", kv[0]: kv[1]}}
            with self.assertRaises(RecipeError):
                plan({**ok, "nodes": [node]})

        tuple(map(check, (("seed", "x"), ("seed", -1), ("steps", 0), ("steps", "9"))))


if __name__ == "__main__":
    unittest.main()
