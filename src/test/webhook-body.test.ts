import { describe, expect, it } from "vitest";

import { formEntriesToJson, parseStructuredWebhookBody } from "@/lib/webhook-body";

describe("parseStructuredWebhookBody", () => {
  it("parses a regular JSON webhook body", () => {
    expect(
      parseStructuredWebhookBody(
        JSON.stringify({
          achternaam: "Red Pepper",
          voornaam: "Thibo",
        }),
        "application/json",
      ),
    ).toEqual({
      achternaam: "Red Pepper",
      voornaam: "Thibo",
    });
  });

  it("parses urlencoded Zapier payloads with nested data keys", () => {
    expect(
      parseStructuredWebhookBody(
        "data%5Bvoornaam%5D=Thibo&data%5Btelefoonnummer%5D=%2B32497327464&source_key=src_test",
        "application/x-www-form-urlencoded",
      ),
    ).toEqual({
      data: {
        telefoonnummer: "+32497327464",
        voornaam: "Thibo",
      },
      source_key: "src_test",
    });
  });

  it("parses a stringified data object in form-style payloads", () => {
    expect(
      formEntriesToJson([
        ["data", "{\"voornaam\":\"Thibo\",\"achternaam\":\"Red Pepper\"}"],
        ["api_key", "gfl_test"],
      ]),
    ).toEqual({
      api_key: "gfl_test",
      data: {
        achternaam: "Red Pepper",
        voornaam: "Thibo",
      },
    });
  });
});
