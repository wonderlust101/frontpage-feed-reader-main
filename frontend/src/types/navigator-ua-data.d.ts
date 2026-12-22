// User-Agent Client Hints are Chromium-only, so TypeScript's DOM types leave navigator.userAgentData out.

interface Navigator {
    readonly userAgentData?: { readonly platform: string };
}
