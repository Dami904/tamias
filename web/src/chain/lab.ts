import { type LabInput, type LabRun, runLab as run } from "tamias-client";
import { POLICY, REALM } from "../config";
import { rpc } from "./tamias";

export { LabInputError, type LabRaw, type LabRun, validate } from "tamias-client";

/** The lab against this site's realm and policy package. */
export function runLab(input: LabInput): Promise<LabRun> {
  return run(input, { rpc, realm: REALM, policy: POLICY });
}
