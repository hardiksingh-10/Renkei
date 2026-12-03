/**
 * Language selector component for Monaco editor.
 * Features:
 * - Language switching
 * - Search and filtering
 * - Synchronized language state
 * - Mobile support
 *
 * By Kunal Das
 */

import { CodeServiceMsg } from "@/types/message";

import type { Monaco } from "@monaco-editor/react";
import { Check, ChevronsUpDown } from "lucide-react";
import type * as monaco from "monaco-editor";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { isMobile } from "react-device-detect";
import { Button } from "@/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { getSocket } from "@/lib/socket";
import { cn } from "@/lib/utils";

interface Language {
	alias: string;
	extensions: string[];
	id: string;
}

const OLYMPIAN_CORE_LANGUAGES = [
	{
		id: "python",
		alias: "Python",
		tag: "⚡ High-Performance Scripts & AI",
		template: `# ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n# Olympian Python Execution Sanctum\n\ndef olympian_manifest(realm):\n    return f"⚡ Deity presence detected in {realm}"\n\npantheon = ["Zeus (Aether)", "Athena (Oracle)", "Hephaestus (Forge)", "Apollo (Light)"]\nprint(olympian_manifest("Mount Olympus"))\nfor idx, god in enumerate(pantheon, 1):\n    print(f"[{idx}] {god} synchronized")\n`,
	},
	{
		id: "javascript",
		alias: "JavaScript",
		tag: "⚡ V8 Node.js Sandbox",
		template: `// ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n// Olympian JavaScript Sanctum\n\nconst deities = [\n  { name: "Zeus", domain: "Thunder & Orchestration" },\n  { name: "Athena", domain: "Wisdom & Oracle" },\n  { name: "Hephaestus", domain: "Forge & Compilers" }\n];\n\nconsole.log("⚡ Renkei Olympus Node Initialized");\ndeities.forEach((d) => console.log(\`✦ [\${d.name}] -> \${d.domain}\`));\n`,
	},
	{
		id: "typescript",
		alias: "TypeScript",
		tag: "⚡ Native Typed Execution",
		template: `// ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n// Olympian TypeScript Sanctum\n\ninterface DeityNode {\n  name: string;\n  domain: string;\n  powerLevel: number;\n}\n\nconst zeus: DeityNode = {\n  name: "Zeus",\n  domain: "Aether & Thunder",\n  powerLevel: 100\n};\n\nconsole.log(\`⚡ Deity: \${zeus.name} | Domain: \${zeus.domain} | Power: \${zeus.powerLevel}\`);\n`,
	},
	{
		id: "cpp",
		alias: "C++",
		tag: "⚒ High-Precision Native MinGW",
		template: `// ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n// Olympian C++ Sanctum\n#include <iostream>\n#include <vector>\n#include <string>\n\nint main() {\n    std::cout << "⚡ RENKEI — The Unity of Olympus\\n";\n    std::cout << "✦ C++ Sanctum Execution Active\\n";\n    std::vector<std::string> realms = {"Aether", "Forge", "Oracle", "Sanctuary"};\n    for (size_t i = 0; i < realms.size(); ++i) {\n        std::cout << "[" << i + 1 << "] Node: " << realms[i] << " synchronized\\n";\n    }\n    return 0;\n}\n`,
	},
	{
		id: "c",
		alias: "C",
		tag: "⚒ Native GCC Engine",
		template: `// ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n// Olympian C Sanctum\n#include <stdio.h>\n\nint main() {\n    printf("⚡ RENKEI — The Unity of Olympus\\n");\n    printf("✦ C Native Sanctum Active (GCC Engine)\\n");\n    printf("✓ Performance: Zero Latency\\n");\n    return 0;\n}\n`,
	},
	{
		id: "java",
		alias: "Java",
		tag: "☕ JVM Enterprise Engine",
		template: `// ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n// Olympian Java Sanctum\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("⚡ RENKEI — The Unity of Olympus");\n        System.out.println("✦ Java Sanctum Engine Running");\n        String[] pantheon = {"Zeus", "Athena", "Poseidon", "Hermes"};\n        for (String deity : pantheon) {\n            System.out.println("✦ Node Presence: " + deity);\n        }\n    }\n}\n`,
	},
	{
		id: "go",
		alias: "Go",
		tag: "🐹 Olympian Goroutines",
		template: `// ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n// Olympian Go Sanctum\npackage main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("⚡ RENKEI — The Unity of Olympus")\n    fmt.Println("✦ Go Olympian Concurrency Engine Active")\n    deities := []string{"Hermes (Speed)", "Apollo (Prophecy)", "Artemis (Hunt)"}\n    for i, deity := range deities {\n        fmt.Printf("[%d] Channel: %s\\n", i+1, deity)\n    }\n}\n`,
	},
	{
		id: "rust",
		alias: "Rust",
		tag: "🦀 Zero-Cost Memory Safety",
		template: `// ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n// Olympian Rust Sanctum\nfn main() {\n    println!("⚡ RENKEI — The Unity of Olympus");\n    println!("✦ Zero-Cost Olympian Safety Engine Active");\n    let realms = vec!["Aether", "Olympus", "Underworld", "Elysium"];\n    for (idx, realm) in realms.iter().enumerate() {\n        println!("[{}] Realm: {}", idx + 1, realm);\n    }\n}\n`,
	},
	{
		id: "sql",
		alias: "SQL",
		tag: "🗄 In-Memory SQLite Tables",
		template: `-- ✦ RENKEI — THE UNITY OF OLYMPUS ✦\n-- In-Memory Olympian Database\nCREATE TABLE deities (id INTEGER PRIMARY KEY, name TEXT, domain TEXT, power INTEGER);\nINSERT INTO deities (name, domain, power) VALUES\n  ('Zeus', 'King of Gods & Thunder', 100),\n  ('Athena', 'Wisdom & Strategic Warfare', 98),\n  ('Hephaestus', 'Master of Forge & Craft', 95),\n  ('Hermes', 'Swift Messenger & Transit', 92);\nSELECT * FROM deities;\n`,
	},
	{
		id: "json",
		alias: "JSON",
		tag: "📦 Data Validator & Formatter",
		template: `{\n  "sanctum": "RENKEI — The Unity of Olympus",\n  "status": "synchronized",\n  "pantheon": [\n    { "name": "Zeus", "power": "Thunder" },\n    { "name": "Athena", "power": "Wisdom" }\n  ]\n}\n`,
	},
	{
		id: "html",
		alias: "HTML",
		tag: "🌐 Live Visual DOM & Tailwind",
		template: `<div class="p-8 text-center bg-[#0B0D12] rounded-xl border border-[#D4AF37]/40 shadow-xl">\n  <h1 class="text-3xl font-extrabold text-[#F0CE68] font-serif">✦ RENKEI — THE UNITY OF OLYMPUS ✦</h1>\n  <p class="mt-3 text-[#E6DEC8]/90">A real-time collaborative cloud IDE for the pantheon of innovators.</p>\n  <button class="mt-5 px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0D12] font-bold hover:bg-[#F0CE68] transition">\n    Explore Sanctuary\n  </button>\n</div>\n`,
	},
	{
		id: "css",
		alias: "CSS",
		tag: "🎨 Stylesheet Analyzer",
		template: `/* ✦ RENKEI — Olympian Stylesheet ✦ */\n.olympian-sanctum {\n  background-color: #0b0d12;\n  color: #f4efe6;\n  border: 1px solid #d4af37;\n  box-shadow: 0 0 24px rgba(212, 175, 55, 0.35);\n}\n.deity-glow {\n  filter: drop-shadow(0 0 12px #f0ce68);\n}\n`,
	},
	{
		id: "markdown",
		alias: "Markdown",
		tag: "📝 Olympian Shared Scrolls",
		template: `# ✦ RENKEI — THE UNITY OF OLYMPUS\n\n## The Pantheon of Powers\n- **Real-Time Collaboration**: Multi-cursor editing with synchronized presence\n- **Shared Olympian Terminal**: Over 14 languages executed in real time\n- **Live Preview Sanctuary**: Instantaneous rendering with Tailwind CSS\n- **Hephaestus Git Forge**: Complete branch & commit workflow\n`,
	},
	{
		id: "shell",
		alias: "Shell / Bash",
		tag: "🐚 Command Environment",
		template: `#!/usr/bin/env bash\n# ✦ RENKEI — THE UNITY OF OLYMPUS ✦\necho "⚡ Renkei Olympus Node Initialized"\necho "✦ Active Deities: Zeus, Athena, Hephaestus, Apollo"\nuptime\n`,
	},
];

interface LanguageSelectionProps {
	className?: string;
	defaultLanguage?: string;
	editor: monaco.editor.IStandaloneCodeEditor | null;
	monaco: Monaco | null;
}

const LanguageSelection = memo(
	({
		monaco,
		editor,
		defaultLanguage = "python",
		className,
	}: LanguageSelectionProps) => {
		const socket = useMemo(() => getSocket(), []);

		const [open, setOpen] = useState(false);
		const [selectedLanguage, setSelectedLanguage] = useState(defaultLanguage);

		// Memoize languages array to prevent unnecessary recalculations
		const languages = useMemo(() => {
			if (!monaco) {
				return [];
			}

			return monaco.languages.getLanguages().map(
				(language: monaco.languages.ILanguageExtensionPoint) =>
					({
						alias: language.aliases?.[0] || language.id,
						extensions: language.extensions || [],
						id: language.id,
					}) as Language,
			);
		}, [monaco]);

		const handleSelect = useCallback(
			(currentValue: string) => {
				const newLanguage = currentValue.split("$")[0];
				setSelectedLanguage(newLanguage);
				setOpen(false);

				const model = editor?.getModel();
				if (!(model && monaco)) {
					return;
				}

				const coreMatch = OLYMPIAN_CORE_LANGUAGES.find(
					(c) => c.alias === newLanguage || c.id === newLanguage,
				);
				const selectedLang = languages.find(
					(l: Language) => l.alias === newLanguage || l.id === newLanguage,
				);
				const targetId = coreMatch?.id || selectedLang?.id || "plaintext";
				monaco.editor.setModelLanguage(model, targetId);

				const currentVal = editor?.getValue().trim();
				// If editor is empty or minimal, auto-populate with the Olympian template
				if ((!currentVal || currentVal.length < 5) && coreMatch?.template) {
					editor?.setValue(coreMatch.template);
				}
			},
			[editor, monaco, languages],
		);

		// Sync with editor's current language
		useEffect(() => {
			if (!(editor && monaco)) {
				return;
			}

			const model = editor.getModel();
			if (!model) {
				return;
			}

			const handleLanguageChange = (langID: string) => {
				const model = editor.getModel();
				if (model) {
					monaco.editor.setModelLanguage(model, langID);
				}
			};

			socket.emit(CodeServiceMsg.SYNC_LANG);
			socket.on(CodeServiceMsg.UPDATE_LANG, handleLanguageChange);

			// Get initial language
			const currentLanguage = model.getLanguageId();
			const language = monaco.languages
				.getLanguages()
				.find((lang: Language) => lang.id === currentLanguage);
			if (language?.aliases?.[0]) {
				setSelectedLanguage(language.aliases[0]);
			}

			// Listen for language changes
			const disposable = model.onDidChangeLanguage((e) => {
				const newLanguage = monaco.languages
					.getLanguages()
					.find((lang: Language) => lang.id === e.newLanguage);
				if (newLanguage?.aliases?.[0]) {
					setSelectedLanguage(newLanguage.aliases[0]);
					socket.emit(CodeServiceMsg.UPDATE_LANG, newLanguage.id);
				}
			});

			return () => {
				socket.off(CodeServiceMsg.UPDATE_LANG, handleLanguageChange);
				disposable.dispose();
			};
		}, [editor, monaco, socket]);

		if (!(monaco && editor)) {
			return null;
		}

		return (
			<Popover onOpenChange={setOpen} open={open}>
				<PopoverTrigger asChild>
					<Button
						aria-expanded={open}
						aria-label="Select programming language"
						className={cn(
							"size-fit justify-between gap-x-1 rounded-sm p-0 pr-1 pl-2 text-xs",
							className,
						)}
						role="combobox"
						variant="ghost"
					>
						{selectedLanguage}
						<ChevronsUpDown className="size-4 opacity-50" />
					</Button>
				</PopoverTrigger>
				<PopoverContent
					className="mr-1 w-80 p-0 border border-[#D4AF37]/40 bg-[#0B0D12] text-[#F4EFE6] shadow-[0_12px_40px_rgba(0,0,0,0.85)]"
					onOpenAutoFocus={(event) => {
						if (isMobile) {
							event.preventDefault();
						}
					}}
					sideOffset={8}
				>
					<Command className="bg-[#0B0D12] text-[#F4EFE6]">
						<CommandInput className="h-9 border-b border-[#D4AF37]/20 text-xs" placeholder="Search languages..." />
						<CommandList className="max-h-[360px] overflow-y-auto">
							<CommandEmpty className="p-3 text-xs text-[#E6DEC8]/60">No language found.</CommandEmpty>
							<CommandGroup heading="✦ 14 OLYMPIAN PANTHEON LANGUAGES ✦" className="[&_[cmdk-group-heading]]:font-['Cinzel',serif] [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[#F0CE68] border-b border-[#D4AF37]/20 pb-2">
								{OLYMPIAN_CORE_LANGUAGES.map((core) => (
									<CommandItem
										className="flex items-center justify-between px-2.5 py-1.5 cursor-pointer text-xs text-[#E6DEC8] hover:bg-[#D4AF37]/15 hover:text-[#F0CE68] transition"
										key={core.id}
										onSelect={handleSelect}
										value={`${core.alias}$${core.id}`}
									>
										<div className="flex flex-col">
											<span className="font-bold text-[#F4EFE6]">{core.alias}</span>
											<span className="text-[10px] text-[#D4AF37]/80 font-mono">
												{core.tag}
											</span>
										</div>
										<Check
											className={cn(
												"ml-2 size-4 shrink-0 transition-opacity text-[#F0CE68]",
												selectedLanguage.toLowerCase() === core.alias.toLowerCase() ||
												selectedLanguage.toLowerCase() === core.id.toLowerCase()
													? "opacity-100"
													: "opacity-0",
											)}
										/>
									</CommandItem>
								))}
							</CommandGroup>

							<CommandGroup heading="All Monaco Languages" className="[&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:text-[#E6DEC8]/60 pt-2">
								{languages
									.filter(
										(lang: Language) =>
											!OLYMPIAN_CORE_LANGUAGES.some(
												(c) =>
													c.id === lang.id ||
													c.alias.toLowerCase() === lang.alias.toLowerCase(),
											),
									)
									.map((language: Language) => (
										<CommandItem
											className="flex items-center justify-between px-2.5 py-1 cursor-pointer text-xs text-[#E6DEC8]/80 hover:bg-[#D4AF37]/10 hover:text-[#F0CE68]"
											key={language.id}
											onSelect={handleSelect}
											value={`${language.alias}$${language.extensions.join(", ")}`}
										>
											<div className="flex flex-col">
												<span>{language.alias}</span>
												{language.extensions.length > 0 && (
													<span className="text-muted-foreground text-[10px]">
														{language.extensions.join(", ")}
													</span>
												)}
											</div>
											<Check
												className={cn(
													"ml-2 size-4 shrink-0 transition-opacity text-[#F0CE68]",
													selectedLanguage === language.alias
														? "opacity-100"
														: "opacity-0",
												)}
											/>
										</CommandItem>
									))}
							</CommandGroup>
						</CommandList>
					</Command>
				</PopoverContent>
			</Popover>
		);
	},
);

LanguageSelection.displayName = "LanguageSelection";

export { LanguageSelection };
