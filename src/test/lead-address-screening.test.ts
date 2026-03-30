import { describe, expect, it } from "vitest";
import { extractLeadAddress, findLeadAddressMatch, normalizeAddressText, parseSingleLineAddress, resolveWebhookAddressParts, splitStreetAddress } from "@/lib/lead-address";

describe("lead-address screening helpers", () => {
  it("normalizes punctuation and casing for address matching", () => {
    expect(normalizeAddressText("Koningin Astridlaan 12, 9000 Gent")).toBe("koningin astridlaan 12 9000 gent");
  });

  it("splits street name and house number", () => {
    expect(splitStreetAddress("Kerkstraat 18B")).toEqual({
      houseNumber: "18B",
      streetName: "Kerkstraat",
    });
  });

  it("extracts a lead address from housing data", () => {
    expect(
      extractLeadAddress({
        postcode: "9000",
        housing_data: {
          city: "Gent",
          straatnaam_en_nummer: "Kerkstraat 18B",
        },
      }),
    ).toMatchObject({
      city: "Gent",
      display: "Kerkstraat 18B, 9000 Gent",
      houseNumber: "18B",
      postcode: "9000",
      streetName: "Kerkstraat",
    });
  });

  it("parses a single-line address with postcode before city", () => {
    expect(parseSingleLineAddress("Sint-Jobsteenweg 89, 2930 Brasschaat")).toEqual({
      city: "Brasschaat",
      postcode: "2930",
      streetAddress: "Sint-Jobsteenweg 89",
    });
  });

  it("parses a single-line address with city before postcode", () => {
    expect(parseSingleLineAddress("De Burburestraat 11, Antwerpen 2000")).toEqual({
      city: "Antwerpen",
      postcode: "2000",
      streetAddress: "De Burburestraat 11",
    });
  });

  it("prefers customData.adres over location.fullAddress for webhook intake", () => {
    expect(resolveWebhookAddressParts({
      customData: {
        adres: "Sint-Jobesteenweg 89, 2930 Brasschaat",
      },
      location: {
        address: "De Burburestraat 11",
        city: "antwerpen",
        fullAddress: "De Burburestraat 11, antwerpen 2000",
        postalCode: "2000",
      },
    })).toEqual({
      rawAddress: "Sint-Jobesteenweg 89, 2930 Brasschaat",
      streetAddress: "Sint-Jobesteenweg 89",
      postcode: "2930",
      city: "Brasschaat",
    });
  });

  it("finds a match when a listing page contains the lead address", () => {
    const address = extractLeadAddress({
      postcode: "9000",
      housing_data: {
        city: "Gent",
        straatnaam_en_nummer: "Kerkstraat 18B",
      },
    });

    expect(address).not.toBeNull();

    const match = findLeadAddressMatch(
      "Nieuw in verkoop: charmante stadswoning op Kerkstraat 18B te 9000 Gent, vlak bij het centrum.",
      address!,
    );

    expect(match).toMatchObject({
      matchedAddress: "Kerkstraat 18B, 9000 Gent",
      score: 92,
    });
  });

  it("does not match unrelated listings in the same city", () => {
    const address = extractLeadAddress({
      postcode: "9000",
      housing_data: {
        city: "Gent",
        straatnaam_en_nummer: "Kerkstraat 18B",
      },
    });

    expect(address).not.toBeNull();

    expect(
      findLeadAddressMatch(
        "Te koop: appartement op Vlaanderenstraat 45 te 9000 Gent.",
        address!,
      ),
    ).toBeNull();
  });
});
