import { expect, test } from "bun:test";
import { PLUGINS, removePluginSlash } from "@/modules/plugin/domain";

test("registered slash commands are removed when their plugin is selected", () => {
  for (const plugin of PLUGINS) {
    expect(removePluginSlash(plugin.slash)).toBe("");
    expect(removePluginSlash(`keep this ${plugin.slash}`)).toBe("keep this ");
  }
});

test("unknown slash text and commands in the middle are preserved", () => {
  expect(removePluginSlash("/other")).toBe("/other");
  expect(removePluginSlash("/profile then text")).toBe("/profile then text");
});
