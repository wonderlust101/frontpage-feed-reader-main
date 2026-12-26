// An email address that breaks before the @ when it must, and anywhere only when a part alone is wider than its box: the
// text around it needs `break-words`.

export function EmailText({ email }: { email: string }) {
    const at = email.lastIndexOf('@');

    if (at <= 0)
        return email;

    return (
        <>
            {email.slice(0, at)}
            <wbr />
            {email.slice(at)}
        </>
    );
}
