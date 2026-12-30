// This site's cookies as the browser writes and reads them. The server reads them with next/headers, which decodes a
// value; what is read here is as it was written.

const A_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

// The string for document.cookie: for the whole site, a year unless told otherwise (0 ends it), Secure on https.
export function siteCookie(name: string, value: string, maxAge = A_YEAR_IN_SECONDS): string {
    return `${name}=${value}; path=/; max-age=${maxAge}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
}

// undefined when there is none, and on the server.
export function readBrowserCookie(name: string): string | undefined {
    if (typeof document === 'undefined')
        return undefined;

    return document.cookie.split('; ').find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}
