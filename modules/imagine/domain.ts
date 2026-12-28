export type SlotImage = { kind: "device"; file: File } | { kind: "profile"; url: string };
export type SlotImages = Readonly<Record<string, SlotImage>>;

export type ImagePick = {
  recipeName: string;
  text: string;
  slot: string;
  images: SlotImages;
};
