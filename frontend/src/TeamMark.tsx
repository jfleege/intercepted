import { teamLogo } from './teamLogo';
import './TeamIdentity.css';
export default function TeamMark({team}: {team: string}) {
  return <span className="team-mark"><img src={teamLogo(team)} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none'; }}/><span>{team}</span></span>;
}
