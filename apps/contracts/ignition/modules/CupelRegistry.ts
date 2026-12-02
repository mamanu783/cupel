import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("CupelRegistryModule", (m) => {
  const registry = m.contract("CupelRegistry");
  return { registry };
});
