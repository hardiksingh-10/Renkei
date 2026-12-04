import type { Monaco } from "@monaco-editor/react";
import type * as monaco from "monaco-editor";
import { toast } from "sonner";

import { parseError } from "@/lib/utils";

const IOS_DEVICE_PATTERN = /iPad|iPhone|iPod/;
const ANDROID_PATTERN = /Android/;
const WINDOWS_PATTERN = /Win/;
const MAC_PATTERN = /Mac/;
const LINUX_PATTERN = /Linux/;
const LEADING_DOT_PATTERN = /^\./;

export const getOS = ():
	| "iOS"
	| "Android"
	| "Windows"
	| "Mac OS"
	| "Linux"
	| "Unknown" => {
	const userAgent = navigator.userAgent;
	const platform = navigator.platform;
	if (IOS_DEVICE_PATTERN.test(userAgent)) {
		return "iOS";
	}
	if (ANDROID_PATTERN.test(userAgent)) {
		return "Android";
	}
	if (WINDOWS_PATTERN.test(platform)) {
		return "Windows";
	}
	if (MAC_PATTERN.test(platform)) {
		return "Mac OS";
	}
	if (LINUX_PATTERN.test(platform)) {
		return "Linux";
	}
	if (["iPhone", "iPad", "iPod"].includes(platform)) {
		return "iOS";
	}
	return "Unknown";
};

interface Language {
	alias: string;
	extensions: readonly string[];
	id: string;
}

let languagesCache: Language[] | null = null;

function getFileExtension(languageId: string, monaco: Monaco): string {
	if (!languagesCache) {
		languagesCache = monaco.languages.getLanguages().map(
			(language: monaco.languages.ILanguageExtensionPoint): Language => ({
				alias: language.aliases?.[0] ?? "Unknown",
				extensions: language.extensions ?? [],
				id: language.id,
			}),
		);
	}

	const language = languagesCache?.find((lang) => lang.id === languageId);
	return language?.extensions[0]
		? `.${language.extensions[0].replace(LEADING_DOT_PATTERN, "")}`
		: ".txt";
}

export const openLocal = (
	monaco: Monaco,
	editor: monaco.editor.IStandaloneCodeEditor | null,
): void => {
	const input = document.createElement("input");
	input.type = "file";
	input.accept = "*.*";

	input.onchange = (e: Event) => {
		const file = (e.target as HTMLInputElement).files?.[0];
		if (!(file && editor)) {
			return;
		}

		const reader = new FileReader();
		reader.onload = (event) => {
			const content = event.target?.result as string;

			const extension = file.name.split(".").pop() || "";
			const languages = monaco.languages.getLanguages();
			const language = languages.find(
				(lang: monaco.languages.ILanguageExtensionPoint) =>
					lang.extensions?.some((ext) => ext.replace(".", "") === extension),
			);

			editor.setValue(content);
			const model = editor.getModel();
			if (model) {
				monaco.editor.setModelLanguage(model, language?.id || "plaintext");
			}
			toast.success("File opened successfully");
		};

		reader.onerror = () => {
			toast.error("Failed to read file");
			throw new Error("Failed to read file");
		};

		reader.readAsText(file);
	};

	input.click();
};

export const saveLocal = (
	monaco: Monaco,
	editor: monaco.editor.IStandaloneCodeEditor | null,
	filename = `codeconnect-${new Date().toLocaleString("en-GB").replace(/[/:, ]/g, "-")}`,
): void => {
	if (!editor) {
		throw new Error("Editor instance is required");
	}

	try {
		const code = editor.getValue();
		const model = editor.getModel();

		if (!model) {
			throw new Error("Editor model not found");
		}

		const extension = getFileExtension(model.getLanguageId(), monaco);
		const fullFilename = `${filename}${extension}`;

		const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
		const url = URL.createObjectURL(blob);

		const link = document.createElement("a");
		link.href = url;
		link.download = fullFilename;

		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
		URL.revokeObjectURL(url);
	} catch (error) {
		throw new Error(`Failed to save file: ${parseError(error)}`);
	}
};
