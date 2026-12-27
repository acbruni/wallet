export const CODE_LENGTH = 8;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const FIRST_QUARTER = 2026 * 4 + 3;
const DAY = 86_400_000;

export const ACCESS_HASHES: string[] = [
  "d9c6a77db2653bfd63c3f57edb9a3cd5e2771a7297e708cd962892c1c830c8f6",
  "4ad09b1e494e21cb895725323b4176d619a15a56c9592986b832daba373809ec",
  "f6b49fe23efa3f7ddfc21175301950d33eb31d029f0e0a2c1f36f5b4f5d0cf0b",
  "355cc64a38e308acef7211c99a58d9404918eefc3c448d6ca2a6b6c3e56ea894",
  "39711bfaf2ce6fdce5792417a16e39ff9887a9d14d4afe5aafb13f8fe432ab6c",
  "a0b0979548daa645063ee194abbb481e9107100d4574e23ab511c9462ec55d1b",
  "70731cdfd77814a3982b042cc3ac2571258c5a3be8cad8018c8f87a3e5f579a1",
  "7181d6b86683e9168afc600663ffb092c1a76fc609a5d6039589026a317c5963",
  "2cef0fe5a795ba05cc5e0366d5d0154c0eb818a765a43d73703c9c2882fd1bec",
  "15cef4e6960e68af494abb2b88e51d21d9a8b1b8a2f5296fd5a98f8168117b24",
  "429ac849773a5889bc169a01bf9e407cfea48e0792bfa2053b9abe9ae6c3f0cd",
  "9a5e0e24c7fb4f5491fa8b8dc8ab425933b0896bbe55337ff14feee433a7c315",
  "6141d435bf732ce46a1b36856e13b37a1dadf6b664c33b33de2bcecb7f9c364a",
  "9df051c747bac19d136d5af1ca8647b78ea4d9504b5ce8068c1811ab42fd5e74",
  "9dde650bd853c2d1731dca526f4b82144b12e0775a7ee9a1b51a78b3cae36d56",
  "2bad40562ee90e13c9766b048589b708675effc9a6cffe98464a198db594f43a",
  "59ae7ff1de4dcc1dec660092fcf36d98662fc2ccff215dd02f1049c81e8a44d6",
  "4e6dee2e529f368083c434fc7d04d23d5acb4a01f6d4467ce38aa6d3d3725e9d",
  "162d953a577d0edf34d6459d03565afec44459323c52b5b07a6aa37d009aaddd",
  "24bf333f01ca445350bcabf0353f6b0ba7ff9853da7d91347d7f2ac7f0efee0a",
  "39a8a0ce72238ec53fc825228547c81f8a6e60552b328da120cd0c63d4cd6ddf",
  "e91cc79e81882c32eee498be3be1ff25ad2d8a33c0387fd4dc5ad2013d3b19ec",
  "b344601868b6a6c8dd416468900fa4bb6ae9efcec9847d8c2d0d864033fc6112",
  "412f43d7a75ea7fdd987f37164f06b307313628da2f010a2ed0a5305def050c2",
  "8884fedc30ce5d617da3239430e2fe4f5ac6956739f62b58850796a0cd155025",
  "86392731edc832dcfaad00e0f106f156daa4cadea2af3384b73d5383ee9d686e",
  "2b8a7d2b43daa6d8ce8f43b93a66a100dc33f9c3327aeb4992cffc85a1dbd926",
  "809229942a061ef71dcf98c714889ecf95056fd21e6806f4dfea0cc493cd61fe",
  "2a43508056715f95fedb9653e133507bea451f9b3c37c684749bd860f7c8c02d",
  "6f5f1a279727612925d3b97760f3a3637630bddfdbf5f5c8aa7437179144f462",
  "15a43654236bb98ecf1637e605aaf5b8e4fe9aea932b312205988d0d355f30e2",
  "37e179b4c61f3057e560c712072993384fdf32079c6cde7fa3cb9838e4993c8d",
  "f20358d648a5c35b7e3f3bcce86ef479134e3aa6e4f61a77ad1dc44592deca20",
  "2300d91fdb3cada8dfec654dbcbcedda69833ffcc283d8b82da6a928c3f769ec",
  "760e8f4d712567a0f7b1e68fdafd7ccbcd34abe8b8e54b8a455c7f1d461aded7",
  "a9e20f5c38bc30517793a09b33d8dcafa90e09da03195fd58731cb616d6eb356",
  "75065e4afe5eeadb20146f5f7c5b8673c9851739fa2ea84968b149cef6307f8b",
  "1d0b2dbcc7113fcd806d8847ef83e4f2aa938d40ff407d22d6fe49d053f10360",
  "57f1b0abf114fae395a8088fdfe9654e6d57d26766a6dc0a33eb2c6ffa0b0471",
  "23dd07c607fdafd7d850d2d6b476344d4d2c1cd3bc566d7832c54d0d8b1e0725",
  "dd8f8d722d705bc8bc67fb590afd88cce566f4a8aa1cbc1d73d58dbd927d2678",
];

const quarterAt = (time: number): number => {
  const d = new Date(time);
  return Math.min(ACCESS_HASHES.length - 1, Math.max(0, d.getFullYear() * 4 + Math.floor(d.getMonth() / 3) - FIRST_QUARTER));
};

export const currentQuarter = () => quarterAt(Date.now());

async function hashOf(code: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("wallet-accesso"), iterations: 300_000 }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkCode(code: string): Promise<{ result: "ok" | "expired" | "wrong"; hash: string }> {
  const hash = await hashOf(code);
  const at = ACCESS_HASHES.indexOf(hash);
  const now = Date.now();
  if (at < 0 || at > quarterAt(now + DAY)) return { result: "wrong", hash };
  return { result: at >= quarterAt(now) ? "ok" : "expired", hash };
}

export async function codeFor(quarter: number, seed: string): Promise<string> {
  if (quarter === 0) return seed;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(seed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`wallet-trimestre-${quarter}`)));
  return [...bytes.subarray(0, CODE_LENGTH)].map((b) => LETTERS[b % LETTERS.length]).join("");
}
