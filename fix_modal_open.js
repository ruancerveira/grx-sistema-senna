
const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/planos/page.tsx", "utf8");

code = code.replace(
  "const [activeTab, setActiveTab] = useState<\"planos\" | \"recorrentistas\">(\"planos\");",
  "const [activeTab, setActiveTab] = useState<\"planos\" | \"recorrentistas\">(\"planos\");\n  const [isSellModalOpen, setIsSellModalOpen] = useState(false);"
);

fs.writeFileSync("src/app/(dashboard)/planos/page.tsx", code);

