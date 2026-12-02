import { fetchBoothItem, parseBoothItemId, toBoothItem } from "./booth-item";

const json = {
  id: 6538026,
  name: "オリジナル3Dモデル『ミルティナ』",
  url: "https://dolosart.booth.pm/items/6538026",
  shop: { name: "DOLOS art", subdomain: "dolosart", url: "https://dolosart.booth.pm/" },
  category: { id: 208, name: "3Dキャラクター", parent: { name: "3Dモデル" } },
};

describe("parseBoothItemId", () => {
  it.each([
    "https://booth.pm/ja/items/6538026",
    "https://booth.pm/en/items/6538026",
    "https://booth.pm/zh-tw/items/6538026",
    "https://booth.pm/items/6538026",
    "https://dolosart.booth.pm/items/6538026",
    "https://booth.pm/ja/items/6538026?utm_source=x",
    "https://booth.pm/ja/items/6538026#variations",
    "booth.pm/ja/items/6538026",
    "  https://booth.pm/ja/items/6538026  ",
  ])("%s から商品 ID を取り出す", (url) => {
    expect(parseBoothItemId(url)).toBe("6538026");
  });

  it.each([
    "",
    "https://dolosart.booth.pm/",
    "https://booth.pm/ja/items/",
    "https://booth.pm/ja/items/123abc",
    "https://example.com/booth.pm/items/1",
    "https://notbooth.pm/items/1",
  ])("%s は商品ページではない", (url) => {
    expect(parseBoothItemId(url)).toBeNull();
  });
});

describe("toBoothItem", () => {
  it("URL はサーバーに保存されている形に揃え、カテゴリから種類を推し量る", () => {
    expect(toBoothItem("6538026", json)).toEqual({
      name: "オリジナル3Dモデル『ミルティナ』",
      url: "https://booth.pm/ja/items/6538026",
      shop: { name: "DOLOS art", subdomain: "dolosart", url: "https://dolosart.booth.pm/" },
      type: "avatar",
    });
  });

  it("種類に当たらないカテゴリでは種類を入れない", () => {
    const item = toBoothItem("1", { ...json, category: { name: "3Dテクスチャ" } });
    expect(item).not.toHaveProperty("type");
  });

  it("名前やショップが無ければ null", () => {
    expect(toBoothItem("1", { ...json, name: " " })).toBeNull();
    expect(toBoothItem("1", { ...json, shop: { ...json.shop, subdomain: undefined } })).toBeNull();
    expect(toBoothItem("1", { name: "x" })).toBeNull();
    expect(toBoothItem("1", null)).toBeNull();
  });
});

describe("fetchBoothItem", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it("商品ページの JSON を取る", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => json });

    await expect(fetchBoothItem("6538026")).resolves.toMatchObject({ name: json.name, type: "avatar" });
    expect(fetchMock).toHaveBeenCalledWith("https://booth.pm/ja/items/6538026.json", expect.anything());
  });

  it("見つからない・通信に失敗したときは null", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    await expect(fetchBoothItem("1")).resolves.toBeNull();

    fetchMock.mockRejectedValueOnce(new Error("network"));
    await expect(fetchBoothItem("1")).resolves.toBeNull();
  });
});
