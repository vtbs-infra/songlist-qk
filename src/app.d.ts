interface Window {
  __songlist_parts?: Promise<Response>[];
}

declare namespace App {
  interface PageData {
    site?: import('#lib/server/site').Site | null;
  }
  interface Locals {
    expiresAt?: number;
  }
}
