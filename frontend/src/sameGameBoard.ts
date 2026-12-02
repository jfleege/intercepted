import {useEffect, useState} from 'react';
import {fetchSnapshot} from './snapshotCache';

type Signal = 'strong' | 'limited' | 'none';
type Leg = {stat:string; threshold:number; player_id:string; name:string; team:string; label:string; probability:number; actual?:number};
type ReceiverLines = {player_id:string; name:string; team:string; receptions:number[]; receiving_yards:number[]};
type Option = {legs:Leg[]; lower:number; upper:number; result:'pending' | 'hit' | 'miss' | 'incomplete' | 'cancelled' | 'push'};
export type Board = {signal:Signal; reason:string; options:Record<string, Option[]>; market_options?:Record<string, Record<string, Option>>; receiver_lines?:ReceiverLines[]; kickoff:string; forecast_at?:string; saved_at:string};
type Snapshot = {season:number; week:number; games:Record<string, Board>};
const maxAge = 72 * 60 * 60 * 1000;

export function useSameGame(season?:number, week?:number) {
  const [snapshot, setSnapshot] = useState<Snapshot|null>(null);
  useEffect(() => {
    if (season == null || week == null) return;
    const controller = new AbortController();
    fetchSnapshot(`${import.meta.env.BASE_URL}same_game/${season}-week-${week}.json`, {signal:controller.signal})
      .then(r => r.json()).then(data => {if (!controller.signal.aborted) setSnapshot(data);}).catch(() => {});
    return () => controller.abort();
  }, [season,week]);
  return snapshot?.season === season && snapshot?.week === week ? snapshot?.games : undefined;
}

export function sameGameBoardStale(board:Board, now:number) {
  return now < Date.parse(board.kickoff) && board.signal !== 'none' &&
    now - Date.parse(board.forecast_at ?? '') > maxAge;
}
