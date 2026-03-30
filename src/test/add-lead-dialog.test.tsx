import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";

import { AddLeadDialog } from "@/components/leads/AddLeadDialog";

const { insertMock, fromMock, toastMock } = vi.hoisted(() => ({
  insertMock: vi.fn(),
  fromMock: vi.fn(),
  toastMock: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: fromMock,
  },
}));

vi.mock("@/hooks/use-toast", () => ({
  toast: toastMock,
}));

describe("AddLeadDialog", () => {
  beforeEach(() => {
    insertMock.mockReset();
    fromMock.mockReset();
    toastMock.mockReset();

    insertMock.mockResolvedValue({ error: null });
    fromMock.mockReturnValue({
      insert: insertMock,
    });
  });

  it("stuurt een handmatig ingevuld adres mee in housing_data", async () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AddLeadDialog />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /lead toevoegen/i }));

    fireEvent.change(screen.getByLabelText("Naam *"), {
      target: { value: "Thibo Test" },
    });
    fireEvent.change(screen.getByLabelText("Adres"), {
      target: { value: "Kerkstraat 12" },
    });
    fireEvent.change(screen.getByLabelText("Postcode *"), {
      target: { value: "1012AB" },
    });

    fireEvent.click(screen.getByRole("button", { name: /^opslaan$/i }));

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Thibo Test",
          postcode: "1012AB",
          housing_data: {
            straatnaam_en_nummer: "Kerkstraat 12",
          },
        }),
      );
    });
  });
});
