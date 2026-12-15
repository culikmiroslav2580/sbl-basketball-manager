# Architektúra online autentifikácie · 8.5.1

Online účet spracúva serverová vrstva Next.js. `/online/formular` prijíma formuláre rovnakého pôvodu a volá Supabase Auth cez jeho REST rozhranie. Formuláre nemajú prístup k databázovému pripojeniu ani k tokenom poskytovateľa. Prístup do lokálnej kariéry je nezávislý od online účtu.

Pri prihlásení server overí podpis JWT, presného vydavateľa, publikum `authenticated`, čas expirácie, rolu, ID používateľa a ID relácie. Pre schválené HTTPS prostredia načítava asymetrické kľúče z dôveryhodného JWKS endpointu. Lokálny test môže výslovne použiť vlastný HS256 podpisový kľúč. PostgreSQL pri každom overení skontroluje zodpovedajúcu reláciu Supabase, overený e-mail, platnosť účtu a vlastný profil. Odhlásenie alebo zánik relácie sa tak prejaví aj v platnosti ešte neexpirovaného JWT.

Prehliadač dostane náhodnú 256-bitovú referenciu v cookie s `HttpOnly`, `SameSite=Lax` a pri HTTPS aj `Secure` a predponou `__Host-`. Databáza uchováva odtlačok referencie a tokeny šifrované pomocou AES-256-GCM. Šifrovanie je viazané na odtlačok a účel relácie. Obnova access tokenu uzamkne riadok relácie a druhé súbežné čítanie použije už obnovené tokeny. Relácia účtu má absolútnu životnosť sedem dní. Relácia na obnovu hesla trvá najviac 15 minút, má samostatný účel a vyčerpá sa pri prvom odoslaní nového hesla.

`resolveOnlineActor` berie identitu iba z overeného serverového čítania cookie. Môže sa odovzdať do existujúcich služieb s kontraktom `ActorResolver`. Prístup ku klubovým dátam naďalej vyžaduje samostatné overenie členstva a mandátu. Zápisy do ligy potrebujú autoritatívny pôvod kariéry, revíziu a platný herný príkaz.

Migrácia vytvorí jednoúčelovú databázovú rolu `sbl_account`. Umožňuje spravovať šifrované relácie a počítadlá pokusov a vykonať úzku funkciu na kontrolu konkrétneho účtu. Odoberie klientské granty na staré pomocné súťažné projekcie s internými UUID. Existujúce bezpečné herné DTO sú samostatná serverová vrstva.

[Konfigurácia účtov](USER_ACCOUNT_SYSTEM.md) · [Overenie](AUTH_SECURITY_REPORT.md)
