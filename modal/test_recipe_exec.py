import unittest

from recipe_exec import RecipeError, plan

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


if __name__ == "__main__":
    unittest.main()
