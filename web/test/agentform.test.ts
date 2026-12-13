import { describe, expect, it } from "vitest";
import { agentArgs } from "../src/ui/agentform";

const AGENT = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const form = { addr: ` ${AGENT} `, limit: "1.5", label: " lead agent ", canDelegate: false };

describe("add agent form", () => {
  // AddAgent(job, agent, limit, canDelegate, label): the owner's tick is what is signed.
  it("passes the delegation choice the owner made, never more", () => {
    expect(agentArgs("7", form)).toEqual(["7", AGENT, "1500000", "false", "lead agent"]);
    expect(agentArgs("7", { ...form, canDelegate: true })?.[3]).toBe("true");
  });

  it("signs nothing for a missing or zero field", () => {
    for (const bad of [{ addr: "g1abc" }, { limit: "" }, { limit: "0" }, { label: "  " }]) {
      expect(agentArgs("7", { ...form, ...bad })).toBeNull();
    }
  });
});
