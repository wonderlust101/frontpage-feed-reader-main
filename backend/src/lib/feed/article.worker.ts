// Runs extractArticle off the server's main thread, so a page that parses slowly can be stopped: the parse is synchronous,
// and a hostile page (thousands of unclosed tags in 20 KB) takes seconds. extractArticleInWorker terminates it.
import { extractArticle } from './article';

declare const self: Worker;

self.onmessage = async (event: MessageEvent<{ html: string; pageUrl: string; previewText: string }>) => {
    const { html, pageUrl, previewText } = event.data;

    try {
        self.postMessage(await extractArticle(html, pageUrl, previewText));
    } catch {
        self.postMessage(null);
    }
};
