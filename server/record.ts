import type { Redis } from "ioredis";
import type { Feature } from "../src/metrics.ts";

export const dayMs = 86400000;
export const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export type Entry = {
  id: string;
  visitor: string;
  at: number;
  feature: Feature | "visit";
};

// One atomic operation for the receipt, counters and backup revision. A short
// window of daily flags lets delayed messages arrive across UTC boundaries
// without treating a visitor as new twice or losing a next-day return.
const count = `
local day,feature,previous,tomorrow,now,cutoff,prefix,ttl=unpack(ARGV)
local visitor,totals,recent,receipt,meta=unpack(KEYS)
if meta and redis.call('HEXISTS',meta,'revision')==0 then return -1 end
local seen=redis.call('HGET',receipt,'seen')
if seen then
 if not meta or tonumber(seen)<=tonumber(redis.call('HGET',meta,'saved')) then return 2 end
 return 0
end
local revision=0
if meta then
 revision=redis.call('HINCRBY',meta,'revision',1)
 redis.call('HSET',meta,'changed',now)
end
local last=redis.call('HGET',visitor,'last')
local function flagsFromLive()
 local flags=','
 for _,name in ipairs(redis.call('HKEYS',visitor)) do
  if name~='last' then flags=flags..name..',' end
 end
 return flags
end
-- Adopt visitors from the previous schema without counting them again.
if last and last>=cutoff and redis.call('HEXISTS',recent,last)==0 then
 redis.call('HSET',recent,last,flagsFromLive())
end
local flags=redis.call('HGET',recent,day)
local following=redis.call('HEXISTS',recent,tomorrow)==1
if not flags then
 local earlier=last and last<day
 local nextDay=nil
 for _,date in ipairs(redis.call('HKEYS',recent)) do
  if date<day then earlier=true end
  if date>day and (not nextDay or date<nextDay) then nextDay=date end
  if date<cutoff then redis.call('HDEL',recent,date) end
 end
 -- The first character retains whether there was an earlier visit outside
 -- the short replay window. Inserting an earlier first visit moves that label.
 if nextDay then
  local nextFlags=redis.call('HGET',recent,nextDay)
  if string.sub(nextFlags,1,1)=='1' then earlier=true
  else
   redis.call('HINCRBY',prefix..nextDay,'returning',1)
   redis.call('HSET',recent,nextDay,'1'..nextFlags)
  end
 end
 flags=earlier and '1,' or ','
 redis.call('HINCRBY',totals,'visitors',1)
 if earlier then redis.call('HINCRBY',totals,'returning',1) end
 local yesterday=redis.call('HGET',recent,previous)
 if yesterday then
  redis.call('HINCRBY',totals,'previous',1)
  if redis.call('EXISTS',prefix..previous)==1 then
   for name in string.gmatch(yesterday,'[^,]+') do
    if name~='1' then redis.call('HINCRBY',prefix..previous,'back:'..name,1) end
   end
  end
 end
 if following then redis.call('HINCRBY',prefix..tomorrow,'previous',1) end
 redis.call('EXPIRE',totals,ttl)
 if not last or last<day then
  redis.call('DEL',visitor)
  redis.call('HSET',visitor,'last',day)
  redis.call('EXPIRE',visitor,ttl)
  last=day
 end
end
if feature~='visit' then
 redis.call('HINCRBY',totals,feature,1)
 if not string.find(flags,','..feature..',',1,true) then
  flags=flags..feature..','
  redis.call('HINCRBY',totals,'u:'..feature,1)
  if following then redis.call('HINCRBY',totals,'back:'..feature,1) end
  if last==day then redis.call('HSET',visitor,feature,1) end
 end
end
redis.call('HSET',recent,day,flags)
redis.call('EXPIRE',recent,172800)
redis.call('HSET',receipt,'seen',revision)
redis.call('EXPIRE',receipt,172800)
return 1`;

export async function record(
  db: Redis,
  prefix: string,
  meta: string | undefined,
  entry: Entry,
  now: number,
) {
  const { visitor, id, at, feature } = entry;
  const names = [
    prefix + "v:" + visitor,
    prefix + "d:" + iso(at),
    prefix + "r:" + visitor,
    prefix + "e:" + id,
  ];
  if (meta) names.push(meta);
  const result = await db.eval(
    count,
    names.length,
    ...names,
    iso(at),
    feature,
    iso(at - dayMs),
    iso(at + dayMs),
    now,
    iso(now - 2 * dayMs),
    prefix + "d:",
    Math.max(1, Math.floor((at + 90 * dayMs - now) / 1000)),
  );
  if (result === -1) throw Error("Recovery pending");
  return result;
}
