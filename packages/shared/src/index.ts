// Code shared by backend and frontend. Keep it framework-free: no Express, no React,
// no Node- or browser-only APIs, so it runs in both.

export * from './api';
export * from './auth';
export * from './deployments';
export * from './slug';
// Types only: a value export would load ./requests, and Zod with it, in the browser.
export type {
    CategoriesUndo,
    CategoryIdsRequest,
    CategoryUndo,
    CreateCategoryRequest,
    EmailUndoRequest,
    FollowCatalogueRequest,
    MarkAllReadRequest,
    MarkItemsReadRequest,
    MoveSubscriptionsRequest,
    PinTarget,
    PinsRequest,
    ReadUndo,
    RemovedSubscription,
    RemoveSubscriptionsRequest,
    SetLayoutsRequest,
    SubscribeRequest,
    SubscriptionUndo,
    UpdateCategoryRequest,
    UpdatePreferencesRequest,
    UpdateSubscriptionRequest,
} from './requests';
