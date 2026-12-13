declare namespace Cloudflare {
  // Injected by the operator after deployment. Never a plaintext config binding.
  interface Env {
    ADMIN_PASSWORD?: string;
  }
}
