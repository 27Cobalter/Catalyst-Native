// BOOTH の商品ページから、アイテムの新規作成フォームに入れる情報を取る。
//
// 商品ページの URL の末尾に `.json` を付けると、BOOTH の Web が使っている商品情報の JSON が返る。
// 公開 API ではないので形が変わりうる。取れなかったり形が違ったりしたら null を返し、手入力に任せる。

import type { EditablePin } from "@/models/epiclese-pin-editor";

export type BoothItem = {
  name: string;
  /** サーバーに保存されている BOOTH のアイテムと同じ `https://booth.pm/ja/items/{id}` の形 */
  url: string;
  shop: {
    name: string;
    /** ショップの URL のサブドメイン。プラットフォームの無い作者の ID として、サーバーはこれを保存する */
    subdomain: string;
    url: string;
  };
  /** BOOTH のカテゴリから推し量れたときだけ入る */
  type?: EditablePin["type"];
};

// https://booth.pm/ja/items/123 、言語の無い https://booth.pm/items/123 、ショップの https://shop.booth.pm/items/123 を受け付ける
const BOOTH_ITEM_URL_PATTERN =
  /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)?booth\.pm\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?items\/(\d+)(?:[/?#]|$)/i;

/** BOOTH の商品ページの URL なら商品 ID、そうでなければ null */
export const parseBoothItemId = (url: string): string | null => url.trim().match(BOOTH_ITEM_URL_PATTERN)?.[1] ?? null;

export const boothItemUrl = (id: string) => `https://booth.pm/ja/items/${id}`;

// アイテムの種類にはっきり当たる「3Dモデル」の子カテゴリだけを対応させる。ほかは種類を推し量らない
const CATEGORY_TYPES: Record<string, EditablePin["type"]> = {
  "3Dキャラクター": "avatar",
  "3D衣装": "cloth",
  "3D靴": "cloth",
  "3D装飾品": "accessory",
  "3D髪型": "hair",
  "3Dツール・システム": "gimmick",
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const nonEmptyString = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

export const toBoothItem = (id: string, json: unknown): BoothItem | null => {
  if (!isRecord(json) || !isRecord(json.shop)) return null;

  const name = nonEmptyString(json.name);
  const shopName = nonEmptyString(json.shop.name);
  const subdomain = nonEmptyString(json.shop.subdomain);
  const shopUrl = nonEmptyString(json.shop.url);
  if (!name || !shopName || !subdomain || !shopUrl) return null;

  const categoryName = isRecord(json.category) ? nonEmptyString(json.category.name) : null;
  const type = categoryName ? CATEGORY_TYPES[categoryName] : undefined;

  return {
    name,
    url: boothItemUrl(id),
    shop: { name: shopName, subdomain, url: shopUrl },
    ...(type ? { type } : {}),
  };
};

/** 商品情報を返す。非公開・削除済み・通信失敗・形が違うときは null */
export const fetchBoothItem = (id: string, signal?: AbortSignal): Promise<BoothItem | null> =>
  fetch(`${boothItemUrl(id)}.json`, { headers: { Accept: "application/json" }, signal })
    .then(async (res) => (res.ok ? toBoothItem(id, await res.json()) : null))
    .catch(() => null);
