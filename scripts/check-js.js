const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const vm = require("vm");

if (!vm.SourceTextModule) {
  const result = spawnSync(process.execPath, ["--no-warnings", "--experimental-vm-modules", __filename], {
    stdio: "inherit",
  });
  process.exit(result.status ?? 1);
}

const projectRoot = path.join(__dirname, "..");
const files = [
  "index.js",
  "lib/web/src/app.js",
  "lib/web/src/config.js",
  "lib/web/src/data.js",
  "lib/web/src/utils.js",
  "lib/web/src/components/appbar.js",
  "lib/web/src/components/modal.js",
  "lib/web/src/pages/cashflowPage.js",
  "lib/web/src/pages/employeesPage.js",
  "lib/web/src/sections/controlSection.js",
  "lib/web/src/sections/employeesSection.js",
  "lib/web/src/sections/infoPanel.js",
  "lib/web/src/sections/requestsSection.js",
  "lib/web/src/sections/mapSection.js",
  "lib/web/src/sections/monitoringSection.js",
  "lib/web/src/sections/positionsSection.js",
  "lib/web/src/sections/profileSection.js",
  "lib/web/src/sections/workplacesSection.js",
  "lib/backend/db.js",
  "lib/backend/api.js",
];

for (const relativePath of files) {
  const filePath = path.join(projectRoot, relativePath);
  const source = fs.readFileSync(filePath, "utf8");
  new vm.SourceTextModule(source, { identifier: filePath });
}

console.log(`Checked ${files.length} JavaScript files.`);
