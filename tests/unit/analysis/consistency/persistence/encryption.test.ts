import { describe, expect, it } from "vitest";
import {
  decryptString,
  encryptString,
  generateDataKey,
} from "../../../../../src/analysis/consistency/persistence/encryption";

describe("encryption", () => {
  describe("encryptString / decryptString", () => {
    it("round-trips a plaintext string", async () => {
      const key = await generateDataKey();
      const plaintext = "The delay is 42 days.";
      const payload = await encryptString(plaintext, key);
      const decrypted = await decryptString(payload, key);
      expect(decrypted).toBe(plaintext);
    });

    it("produces a different ciphertext each time", async () => {
      const key = await generateDataKey();
      const plaintext = "same text";
      const a = await encryptString(plaintext, key);
      const b = await encryptString(plaintext, key);
      expect(a.ciphertext).not.toBe(b.ciphertext);
    });

    it("fails to decrypt with a different key", async () => {
      const keyA = await generateDataKey();
      const keyB = await generateDataKey();
      const payload = await encryptString("secret", keyA);
      await expect(decryptString(payload, keyB)).rejects.toThrow();
    });

    it("rejects a tampered ciphertext", async () => {
      const key = await generateDataKey();
      const payload = await encryptString("authentic plaintext", key);
      // Flip the first character of the ciphertext to simulate tampering
      const tamperedCiphertext =
        payload.ciphertext[0] === "A"
          ? "B" + payload.ciphertext.slice(1)
          : "A" + payload.ciphertext.slice(1);
      const tampered = { ...payload, ciphertext: tamperedCiphertext };
      await expect(decryptString(tampered, key)).rejects.toThrow();
    });

    it("fails when the additional authenticated data differs", async () => {
      const key = await generateDataKey();
      const payload = await encryptString("revision text", key, "revision-1");
      await expect(decryptString(payload, key, "revision-2")).rejects.toThrow();
      await expect(decryptString(payload, key, "revision-1")).resolves.toBe("revision text");
    });
  });

  describe("generateDataKey", () => {
    it("creates an ephemeral non-extractable key", async () => {
      const key = await generateDataKey();
      expect(key.extractable).toBe(false);
    });
  });
});
