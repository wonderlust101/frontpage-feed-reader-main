import { expect, test } from 'bun:test';

test('a failed comparison of two elements prints a line of each, never the whole window', () => {
    const [saved, other] = ['Save', 'Cancel'].map((text) => Object.assign(document.createElement('button'), { textContent: text }));
    let message = '';

    try {
        expect(saved).toBe(other);
    } catch (err) {
        message = (err as Error).message;
    }

    expect(message).toContain('<button>Save</button>');
    expect(message.length).toBeLessThan(1000);
});
