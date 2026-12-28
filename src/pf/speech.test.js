import { describe, expect, it, vi } from "vitest";

import { createSpeaker, pickVoice } from "@pf/speech.js";

const settle = () => new Promise((resolve) => setTimeout(resolve));

/** A voice whose lines end only when told to. */
const fakeVoice = () => {
  const said = [];
  let finish = null;
  return {
    said,
    end: () => finish(),
    prepare: (text) => () => {
      said.push(text);
      return new Promise((resolve) => (finish = resolve));
    },
    stop: vi.fn(() => finish?.()),
  };
};

describe("createSpeaker", () => {
  it("says sentences one after another", async () => {
    const voice = fakeVoice();
    const speaker = createSpeaker(() => voice);
    speaker.say("Good move. It helps.");
    speaker.say("Your move.");
    expect(voice.said).toEqual(["Good move."]);
    voice.end();
    await settle();
    expect(voice.said).toEqual(["Good move.", "It helps."]);
    voice.end();
    await settle();
    voice.end();
    await settle();
    expect(voice.said.at(-1)).toBe("Your move.");
    expect(speaker.isBusy()).toBe(false);
  });

  it("drops the rest when stopped, and can speak again at once", async () => {
    const voice = fakeVoice();
    const speaker = createSpeaker(() => voice);
    speaker.say("One. Two.");
    speaker.stop();
    speaker.say("Three.");
    await settle();
    expect(voice.said).toEqual(["One.", "Three."]);
    expect(speaker.isBusy()).toBe(true);
    voice.end();
    await settle();
    expect(speaker.isBusy()).toBe(false);
  });

  it("carries on after a line fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const said = [];
    const speaker = createSpeaker(() => ({
      prepare: (text) => async () => {
        if (text === "One.") throw new Error("no");
        said.push(text);
      },
      stop: () => {},
    }));
    speaker.say("One. Two.");
    await settle();
    expect(said).toEqual(["Two."]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe("pickVoice", () => {
  const voice = (name, lang, localService = true, isDefault = false) => ({
    name,
    lang,
    localService,
    default: isDefault,
  });

  it("uses only English voices that stay on the device", () => {
    expect(
      pickVoice([voice("online", "en-US", false, true), voice("fr", "fr-FR")]),
    ).toBeNull();
    const voices = [voice("uk", "en-GB"), voice("us", "en-US")];
    expect(pickVoice(voices).name).toBe("us");
    expect(
      pickVoice([...voices, voice("mine", "en-AU", true, true)]).name,
    ).toBe("mine");
  });
});
