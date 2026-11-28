export const avatars = ['/avatars/jade.svg','/avatars/peak.svg'] as const
export const validName = (value:string) => /^[A-Za-z0-9\u4e00-\u9fff]{2,16}$/u.test(value)
export interface Profile {display_name:string;avatar_url:string|null}
