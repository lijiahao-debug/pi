// The coding app's start screen (`start-composer.tsx`) in a page (`test/coding-page.tsx`), at a phone's width
// and a desktop's: placed by another app through its token (`StartComposer`, `test/plugins/coding-start-probe`), the
// session its first message made goes to the app's `onStarted`, the address left alone, the message sent into that
// session's conversation (the real server's, a test's model answering); mentions dragged over it, away from its field, show the drop
// zone and go into its composer (files dropped: `plugins/transcript/test/attach.test.ts`). A send made before the
// place's Defaults answered waits for them: no session is made before, and it is made Private as they say. The privacy,
// the Defaults' wait and the first-login submit in a browser on the real server: `start-composer.test.ts`. A draft
// keeps its picked project across visits to a session or Settings until it is sent or cleared.

// roam-test: plugins src/api/v1/testing/faux-model-provider

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	invalid,
	type SessionId,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { MentionPart, MentionTypeName } from "@earendil-works/pi-roam/v1/mentions";
import { SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { AgentConversation, SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { DESKTOP, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import type { ComponentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { navigate } from "@earendil-works/pi-roam/v1/web";
import { dragMentions } from "@earendil-works/pi-roam/v1/web/mentions";
import { waitFor } from "@testing-library/dom";
import { at, codingPage } from "../../../test/coding-page.tsx";
import { menuClosed, pickRow } from "../../../test/command-menu.ts";
import { homeFolder, modelProvider } from "../../../test/component-world.node.ts";
import { drag, dragData } from "../../../test/drag-data.ts";
import { ownerCalls } from "../../../test/owner-calls.node.ts";
import startProbe from "../../../test/plugins/coding-start-probe/web.tsx";
import { back, here, present } from "../../../test/world-page.tsx";
import { ownThing, pathTo, press } from "./app-page.ts";

/** The start screen's field and its Send. */
const FIELD = "[data-coding-start-composer] [data-message]";
const SEND = "[data-coding-start-composer] [data-composer-send]:not([disabled])";

/** Where the probe app places the start screen: at the last place of `path`. */
const startAt = (path: readonly WorkspaceId[]) => pathTo(path, "?app=roam-coding-start-probe.app");

/**
 * The start screen placed by the probe app at p3, or at Pi, at `viewport`, a model reaching every session, p3's Defaults
 * sharing new sessions or not.
 */
async function placed(viewport: Viewport, shared: boolean, where: "p3" | "pi" = "p3") {
	return codingPage(
		{ viewport, conversations: true, facets: [{ name: "coding-start-probe", facet: startProbe }] },
		async ({ pi, p3, person, things }) => {
			await modelProvider(pi, person, "Faux");
			const defaults = await ownThing(things, SessionDefaultsKind, p3);
			await ownerCalls(SessionDefaultsKind.name, { workspace: p3, thing: defaults }, "setFields", { shared });
			return { defaults, address: startAt(where === "p3" ? [pi, p3] : [pi]) };
		},
	);
}

/** Writes `text` into the start screen's field and sends it. */
async function send(page: ComponentPage, text: string): Promise<void> {
	const field = await present(FIELD);
	await page.user.type(field, text);
	await waitFor(() => assert.ok(field.textContent?.includes(text), "the message typed"));
	await page.user.click(await present(SEND));
}

/** The workspaces right below `place`. */
const below = async (page: ComponentPage, place: WorkspaceId): Promise<readonly WorkspaceId[]> =>
	(await page.things.children(place)).map(({ workspace }) => workspace);

/** The session makes the page asked for: each one's place and arguments. */
const makes = (page: ComponentPage) =>
	page.calls.log
		.filter(({ method }) => method === "makeWorkspace")
		.map(({ params, args }) => ({
			at: (params as { readonly workspace: WorkspaceId }).workspace,
			...(args[0] as { readonly kind: string; readonly input: { readonly shared?: boolean } }),
		}));

for (const viewport of [PHONE, DESKTOP]) {
	const form = viewport.phone ? "phone" : "desktop";

	describe(`the start screen placed by another app (${form})`, () => {
		it(`placed by another app, hands the session it started to onStarted and leaves the address (${form})`, async () => {
			const { page, p3 } = await placed(viewport, true);
			await present(FIELD);
			await page.loaded();
			const before = [here(), page.moves.length];
			const already = await below(page, p3);
			await send(page, "Started elsewhere");
			const started = await present("[data-test-started]");
			assert.deepEqual(
				makes(page).map(({ at, kind }) => [at, kind]),
				[[p3, SessionWorkspace.name]],
				"a session made in p3",
			);
			const made = (await below(page, p3)).filter((id) => !already.includes(id));
			assert.deepEqual([started.dataset.testStarted], made, "the session made is the one handed over");
			await waitFor(() =>
				assert.ok(
					page.calls.log.some(
						({ contract, method, params, args }) =>
							contract === AgentConversation.name &&
							method === "submit" &&
							(params as { readonly session: SessionId }).session === made[0] &&
							JSON.stringify(args).includes("Started elsewhere"),
					),
					"the message sent into it",
				),
			);
			await page.loaded();
			assert.deepEqual([here(), page.moves.length], before, "nothing navigated");
		});

		it(`takes mentions dropped on it, away from the field, into its composer, as a session's conversation does (${form})`, async () => {
			const { page, p3 } = await placed(viewport, true);
			const field = await present(FIELD);
			await page.loaded();
			const data = dragData();
			dragMentions(data as DataTransfer, { from: p3, mentions: [FILE] }, "/w/a.txt");
			// Over the heading, away from the field: the start composer is the zone.
			drag(await present("[data-coding-start-composer] h2"), "dragover", data);
			await waitFor(() =>
				assert.equal(
					document.querySelector("[data-attach-drop-scrim]")?.getAttribute("data-attach-drop-scrim"),
					"mentions",
				),
			);
			drag(field, "drop", data);
			await waitFor(() => assert.ok(field.textContent?.includes("a.txt"), "the dropped file's chip in the field"));
		});
	});
}

it("keeps the project picked for a draft across a visit to a session and makes the session there", async () => {
	const { page, p3, other, loose } = await codingPage(
		{ viewport: DESKTOP, conversations: true },
		async ({ pi, p3, person, place }) => {
			await modelProvider(pi, person, "Faux");
			const other = await place("other", pi, Project, { folder: await homeFolder("other") });
			return { address: at([pi, p3]), other };
		},
	);
	await press(page, `[data-coding-where="${p3}"]`);
	await pickRow(page, "other");
	await waitFor(menuClosed);
	await present(`[data-coding-where="${other}"]`);
	await page.user.type(await present(FIELD), "For other");
	await press(page, `[data-coding-row="${loose}"]`);
	await present(`[data-coding-session="${loose}"]`);
	await back();
	const field = await present(FIELD);
	await waitFor(() => assert.ok(field.textContent?.includes("For other")));
	assert.equal((await present("[data-coding-where]")).dataset.codingWhere, other);
	await page.user.click(await present(SEND));
	await waitFor(() => assert.equal(makes(page).length, 1));
	assert.equal(makes(page)[0]!.at, other);
	const session = await present("[data-coding-session]");
	assert.deepEqual(await below(page, other), [session.dataset.codingSession]);
	await back();
	await present(`[data-coding-where="${p3}"]`);
});

/** Go to Global settings and back, without waiting for an outstanding session make. */
async function visitSettings(page: ComponentPage, pi: WorkspaceId) {
	await page.user.click(await present("[data-coding-pi-settings]"));
	await present(`[data-things-workspace-settings="${pi}"]`);
	await page.user.click(await present('[data-coding-pi-settings][aria-pressed="true"]'));
	return present(FIELD);
}

/** A start at Global with p3 picked, ready to send. */
async function pickedProject() {
	const { page, pi, p3 } = await codingPage({ viewport: DESKTOP, conversations: true }, async ({ pi, person }) => {
		await modelProvider(pi, person, "Faux");
		return { address: at([pi]) };
	});
	await press(page, `[data-coding-where="${pi}"]`);
	await pickRow(page, "p3");
	await waitFor(menuClosed);
	await present(`[data-coding-where="${p3}"]`);
	await page.loaded();
	return { page, pi, p3 };
}

it("restores the picked project when the new session's main conversation cannot be read", async () => {
	const { page, pi, p3 } = await pickedProject();
	const make = page.calls.hold(Workspace, "makeWorkspace");
	await send(page, "For p3");
	await make.made;
	await page.user.click(await present("[data-coding-pi-settings]"));
	await present(`[data-things-workspace-settings="${pi}"]`);
	page.calls.refuseHolds(Workspace, "Session unavailable");
	make.release();
	await page.loaded();
	page.calls.refuseHolds(Workspace, null);
	await press(page, '[data-coding-pi-settings][aria-pressed="true"]');
	const field = await present(FIELD);
	await waitFor(() => assert.equal(field.textContent, "For p3"));
	assert.equal((await below(page, p3)).length, 2, "new session alongside Deploy fix");
	assert.equal((await present("[data-coding-where]")).dataset.codingWhere, p3);
});

for (const writing of [false, true]) {
	it(
		writing
			? "a late refusal leaves the newer draft at Global"
			: "retries in the picked project after a late refusal",
		async () => {
			const { page, pi, p3 } = await pickedProject();
			const make = page.calls.hold(Workspace, "makeWorkspace");
			await send(page, "For p3");
			await make.made;
			const field = await visitSettings(page, pi);
			assert.equal(field.textContent, "");
			if (writing) await page.user.type(field, "For Global");
			make.refuse(invalid("args", "Try again"));
			await waitFor(() => assert.ok(field.textContent?.includes("For p3")));
			await page.loaded();
			if (writing) {
				const again = await visitSettings(page, pi);
				await waitFor(() => assert.ok(again.textContent?.includes("For Global")));
				assert.equal((await present("[data-coding-where]")).dataset.codingWhere, pi);
			} else {
				await page.user.click(await present(SEND));
				await waitFor(() => assert.equal(makes(page).length, 2));
				assert.deepEqual(
					makes(page).map(({ at }) => at),
					[p3, p3],
				);
			}
		},
	);
}

it("keeps a refused draft's project through Settings and forgets it once the draft is cleared", async () => {
	const { page, pi, p3 } = await codingPage({ viewport: DESKTOP, conversations: true }, ({ pi }) => ({
		address: at([pi]),
	}));
	await press(page, `[data-coding-where="${pi}"]`);
	await pickRow(page, "p3");
	await waitFor(menuClosed);
	await present(`[data-coding-where="${p3}"]`);
	await send(page, "x");
	await present("[data-coding-start-login]");
	const field = await visitSettings(page, pi);
	await waitFor(() => assert.equal(field.textContent, "x"));
	await present(`[data-coding-where="${p3}"]`);
	await page.user.click(field);
	await page.user.keyboard("{End}{Backspace}");
	await waitFor(() => assert.equal(field.textContent, ""));
	await visitSettings(page, pi);
	await present(`[data-coding-where="${pi}"]`);
});

describe("the start screen's send before the place's Defaults answered", () => {
	it("waits for them: no session made before they answer, then made Private as they say", async () => {
		// From Pi's start screen, p3's models there already: what p3's then still waits for is its Defaults.
		const { page, pi, p3, defaults } = await placed(DESKTOP, false, "pi");
		await present(FIELD);
		page.host.hold(SessionModels, { workspace: p3, agents: "new" }, context);
		await page.loaded();
		page.frames.gate(defaults);
		navigate(startAt([pi, p3]));
		await waitFor(() => assert.ok(page.frames.held().length > 0, "the page asks for the Defaults"));
		await send(page, "Keep it to us");
		await waitFor(() =>
			assert.ok(!document.querySelector(FIELD)?.textContent?.includes("Keep it to us"), "the send took the message"),
		);
		assert.deepEqual(makes(page), [], "no session made before the place's Defaults answered");
		page.frames.release();
		await waitFor(() => assert.equal(makes(page).length, 1, "the session made once they answered"));
		assert.equal(makes(page)[0]!.input.shared, false, "made Private, as the Defaults it waited for say");
	});
});

/** A file's mention as the Files pane's rows drag it. */
const FILE: MentionPart = {
	kind: "mention",
	type: "pi.files.file" as MentionTypeName,
	subject: { machine: "m1", path: "/w/a.txt" },
	label: "a.txt",
};
