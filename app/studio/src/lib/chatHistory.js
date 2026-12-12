// Each video's conversation, kept in the browser between visits.

export const loadChat = (name) => JSON.parse(localStorage.getItem(`chat:${name}`) ?? "null");

export const saveChat = (name, messages) => localStorage.setItem(`chat:${name}`, JSON.stringify(messages));
