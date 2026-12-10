import { beforeEach, describe, expect, it } from "vitest";

import { listRequests, type Request } from "@/lib/requests";

import { submitRequest, type RequestFormState } from "./actions";

const initialRequestFormState: RequestFormState = { errors: {} };

const globalForRequests = globalThis as unknown as {
  workbotRequests?: Request[];
};

function form(entries: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    formData.set(key, value);
  }
  return formData;
}

beforeEach(() => {
  globalForRequests.workbotRequests = [];
});

describe("submitRequest", () => {
  it("校验失败返回对应字段错误且不入库", async () => {
    const state = await submitRequest(
      initialRequestFormState,
      form({ title: "", team: "marketing", priority: "urgent" }),
    );
    expect(state.errors.title).toBeDefined();
    expect(state.errors.team).toBeDefined();
    expect(state.errors.priority).toBeDefined();
    expect(await listRequests()).toHaveLength(0);
  });

  it("缺省 details/priority 时按默认值入库", async () => {
    await expect(
      submitRequest(
        initialRequestFormState,
        form({ title: "Replace badge", team: "support" }),
      ),
    ).rejects.toThrow();
    const list = await listRequests();
    expect(list).toHaveLength(1);
    expect(list[0].details).toBe("");
    expect(list[0].priority).toBe("normal");
    expect(list[0].status).toBe("open");
  });

  it("成功后 redirect 到 /requests（抛 NEXT_REDIRECT）", async () => {
    await expect(
      submitRequest(
        initialRequestFormState,
        form({ title: "Order chairs", team: "finance", priority: "high" }),
      ),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT"),
    });
    expect(await listRequests()).toHaveLength(1);
  });
});
