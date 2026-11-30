import { migrateBoardMulti } from "./migrate-board-multi/run";

const root = process.env.NEXUS_VAULT_PATH;
if (!root) {
  console.error("Ustaw NEXUS_VAULT_PATH (ścieżka do Vault/)");
  process.exitCode = 1;
} else {
  const { exitCode, message } = migrateBoardMulti(root);
  (exitCode === 0 ? console.log : console.error)(message);
  process.exitCode = exitCode;
}
