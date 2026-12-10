"""Explicit reviewed identity links only. Run manually; no fetching during builds or game play."""
import concurrent.futures,datetime,hashlib,html,json,pathlib,re,urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[2]
LINKS=json.loads((ROOT/'src/data/players/imports/official-player-links.json').read_text())
AS_OF='2026-12-10'; CACHE=pathlib.Path('/tmp/sbl-official-profile-cache');CACHE.mkdir(exist_ok=True)
def plain(s):return html.unescape(re.sub('<[^>]*>','',s)).strip()
def integer(s):
 return int(s) if re.fullmatch(r'\d+',s) else None
def season_snapshot(link,season,tournament):
 source=link['url'] if tournament==11641 else link.get('previousUrl')
 if not source:return None
 key=hashlib.sha256(source.encode()).hexdigest();file=CACHE/(key+'.html')
 if not file.exists():file.write_bytes(urllib.request.urlopen(source,timeout=30).read())
 content=file.read_text();logs=[]
 for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>',content,re.S):
  cells=[plain(x) for x in re.findall(r'<td\b[^>]*>(.*?)</td>',row,re.S)]
  match=re.search(r'/match/(\d+)/',row)
  if len(cells)!=17 or not match:continue
  try:date=datetime.datetime.strptime(cells[1],'%d.%m.%Y').date().isoformat()
  except ValueError:continue
  y=int(season[:4]);
  if not (str(y)+'-07-01'<=date<=str(y+1)+'-06-30' and date<=AS_OF):continue
  mins=integer(cells[2]);shots=[]
  for i in [3,4,5,6]:
   m=re.match(r'(\d+)\s*/\s*(\d+)',cells[i]);shots.append([int(m[1]),int(m[2])] if m else [None,None])
  nums=[integer(cells[i]) for i in [7,9,10,11,12,13,14]]
  if mins is None or any(x is None for x in nums) or any(x is None for pair in shots for x in pair):continue
  pts,off,deff,stl,assists,blocks,tov=nums
  if pts!=shots[0][0]*2+shots[1][0]*3+shots[3][0]:continue
  # A zero-minute/DNP entry is not fabricated as a played game.
  if mins<=0:continue
  logs.append({'gameId':match[1],'date':date,'minutes':mins,'points':pts,'assists':assists,'rebounds':off+deff,'steals':stl,'blocks':blocks,'turnovers':tov,'FGA':shots[2][1],'FTA':shots[3][1],'FGM':shots[2][0],'threePM':shots[1][0],'FTM':shots[3][0],'source':source,'offensiveRebounds':off,'defensiveRebounds':deff,'twoPA':shots[0][1],'threePA':shots[1][1]})
 if not logs:return None
 logs=sorted({x['gameId']:x for x in logs}.values(),key=lambda x:(x['date'],x['gameId']))
 fields=['minutes','points','assists','rebounds','steals','blocks','turnovers','FGA','FTA','FGM','threePM','FTM','offensiveRebounds','defensiveRebounds','twoPA','threePA']
 return {'season':season,'units':'totals','gamesPlayed':len(logs),'gamesAvailable':None,**{f:sum(x[f] for x in logs) for f in fields},'gameLogs':logs,'source':source,'sourceDate':AS_OF,'throughDate':logs[-1]['date'],'minutesPrecision':'rounded','sourceSha256':hashlib.sha256(content.encode()).hexdigest()}
def fetch(link):
 result={'sourceRosterId':link['playerId'],'sourceName':link['name'],'current':None,'previous':None}
 for key,season,tournament in [('current','2026/27',11641),('previous','2025/26',11613)]:
  try:result[key]=season_snapshot(link,season,tournament)
  except Exception as e:result[key]=None;print('Unavailable',link['playerId'],season,type(e).__name__)
 return result
if __name__=='__main__':
 data=list(concurrent.futures.ThreadPoolExecutor(3).map(fetch,LINKS))
 out={'schemaVersion':1,'retrievedAt':AS_OF,'provider':'Slovenská basketbalová asociácia – oficiálne hráčske boxscore','players':data}
 (ROOT/'src/data/players/imports/official-stats.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
 print('Imported',len(data),'current',sum(p['current'] is not None for p in data),'previous',sum(p['previous'] is not None for p in data))
