import { afterEach, describe, expect, it, vi } from "vitest";

import { submitGeneratedRequest } from "./generated-request-action";

describe("submitGeneratedRequest", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not call the API when the generated form is invalid", async () => {
    const fetchMock = vi.fn();
    const setPath = vi.fn();

    await submitGeneratedRequest(
      {
        form: {
          title: "",
          details: "",
          team: "operations",
          priority: "normal",
        },
      },
      setPath,
      fetchMock,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(setPath).toHaveBeenCalledWith(
      "/submission",
      expect.objectContaining({ status: "error" }),
    );
  });

  it("posts valid form values and resets the form on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const setPath = vi.fn();

    await submitGeneratedRequest(
      {
        form: {
          title: "Day9 test request",
          details: "Printer offline",
          team: "operations",
          priority: "high",
        },
      },
      setPath,
      fetchMock,
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/requests",
      expect.objectContaining({ method: "POST" }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toEqual({
      title: "Day9 test request",
      details: "Printer offline",
      team: "operations",
      priority: "high",
    });
    expect(setPath).toHaveBeenCalledWith(
      "/form",
      expect.objectContaining({ title: "", team: "operations" }),
    );
    expect(setPath).toHaveBeenCalledWith(
      "/submission",
      expect.objectContaining({ status: "success" }),
    );
  });

  it("shows API validation errors without clearing user input", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "Validation failed",
          issues: { fieldErrors: { title: ["Title is too long."] } },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );
    const setPath = vi.fn();

    await submitGeneratedRequest(
      {
        form: {
          title: "A valid-looking title",
          details: "",
          team: "finance",
          priority: "low",
        },
      },
      setPath,
      fetchMock,
    );

    expect(setPath).toHaveBeenCalledWith(
      "/submission",
      expect.objectContaining({
        status: "error",
        message: "Title is too long.",
      }),
    );
    expect(setPath).not.toHaveBeenCalledWith("/form", expect.anything());
  });
});
