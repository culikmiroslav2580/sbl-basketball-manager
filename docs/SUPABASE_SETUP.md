# Supabase · izolované vývojové prostredie

Offline hra používa IndexedDB a nevyžaduje úpravu konfigurácie. Supabase je samostatný databázový projekt na vývoj fáz 8.3 a 8.4. Príklad konfigurácie obsahuje len lokálnu adresu a prázdne hodnoty. [.env.example](../.env.example)

## Lokálne spustenie

1. Nainštaluj Docker a Supabase CLI s podporou PostgreSQL 17. Konfigurácia bola overovaná s CLI 2.75.0.
2. V koreňovom adresári spusti `supabase start`. Lokálne API používa port 54321, PostgreSQL 54322 a Studio 54323. Data API vystavuje iba `sbl_api`. Služby spúšťaj na izolovanom vývojovom hoste a porty lokálneho Supabase nesprístupňuj mimo neho. Registrácia, anonymné účty, Realtime a Storage sú vypnuté.
3. Na čistom lokálnom prostredí spusti nižšie uvedené testy. Súbory s testovacími účtami sa nenačítavajú pri nasadení migrácie.
4. Existujúci lokálny projekt s dátami aktualizuj príkazom `supabase migration up --local`. Príkaz `supabase db reset --local` patrí iba do dočasného prostredia, pretože vymaže jeho dáta.

```bash
npm run test:database
npm run test:database -- postgrest
npm run test:database -- supabase
```

Prvý príkaz vytvorí izolovaný PostgreSQL 17 v Dockeri bez prístupu na sieť, aplikuje migrácie a spustí aj súbežné testy. Režim `postgrest` použije dočasný PostgreSQL a PostgREST 14.3. Overí vystavené schémy a čítanie cez podpísané testovacie JWT. Režim `supabase` používa už spustený lokálny Supabase. SQL testy pracujú v transakcii s rollbackom, používajú skutočné `auth.users` a `auth.uid()` a následne overia vystavenie schém a granty cez PostgREST. Ak CLI nie je na PATH, nastav `SBL_SUPABASE_CLI` na cestu k binárnemu súboru. Všetky režimy pracujú bez cloudových kľúčov a bez URL vzdialenej databázy.

Ak organizácia povoľuje Docker Hub a predvolený ECR je nedostupný, CLI 2.75.0 umožňuje spustiť základné služby takto.

```bash
SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io supabase start \
  -x studio,postgres-meta,mailpit,edge-runtime,logflare,vector,supavisor
```

## Samostatný staging

Staging je voliteľný. Použi schválený samostatný projekt a účet s migračnými právami. V nastavení Data API zvoľ iba schému `sbl_api`, vypni verejnú registráciu a anonymné účty. Nepoužívaj produkčné údaje. Premenné a prihlasovacie údaje ulož do správcu tajomstiev prostredia. Databázové heslá, prístupové tokeny a kľúče `service_role` alebo `sb_secret_…` nepatria do Git repozitára, premenných `NEXT_PUBLIC_*` ani do klientského balíka.

```bash
supabase link --project-ref "$SUPABASE_PROJECT_REF"
supabase db push --dry-run
supabase db push
supabase migration list --linked
```

Pred aplikovaním over cieľový projekt a diff migrácií. Po aplikovaní over nastavenie schém, rolí a migrácie na stagingu. SQL testy s fixture dátami spúšťaj v izolovanom lokálnom prostredí. Oprávnenia na budúce serverové spojenie budú pridelené osobitnej identite pre pracovníka a plánovač. Skupinové roly z migrácie sa samy neprihlasujú.

## Online účty

Lokálna konfigurácia Auth používa šablóny overenia adresy a obnovy hesla. Pre schválený jednorazový integračný test spusti `npm run test:auth` z pripraveného produkčného buildu. Skript používa samostatné obrázky GoTrue, PostgreSQL, PostgREST, Kong a Mailpit. Bežná konfigurácia naďalej blokuje signup. Výslovné zapnutie účtov, produkčné požiadavky na HTTPS a konfiguráciu podpisu popisuje dokumentácia účtov. [Online účty](USER_ACCOUNT_SYSTEM.md)
