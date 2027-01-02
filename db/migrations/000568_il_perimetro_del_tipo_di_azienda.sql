-- 000568_il_perimetro_del_tipo_di_azienda.sql
--
-- Dentro un tenant gli elenchi di catalogo mostrano solo le voci del suo tipo di azienda
-- (ADR-0039, ADR-0043 I21, ADR-0046; regola di Enzo del 2026-12-07, approvata il 2027-01-02).
-- Piano: docs/piani/filtro-tipo-azienda_20270102/PIANO.md.
--
-- CHE COSA FA
--   1. Compone il perimetro dei due tipi di azienda che hanno un tenant (banca retail e consulenza) nelle
--      righe di sys.sys_blueprint_content_perimeters della versione PUBLISHED, con origine 'COMPOSTO'.
--      Un perimetro arrivato dal datastore (altra origine) non si tocca e non si mescola.
--   2. Dichiara il settore dei tre indicatori di fabbrica, dei tre corsi di produzione e delle tre famiglie di
--      competenze manuali del catalogo comune.
--   3. Crea le funzioni che rispondono alla domanda «quali voci vede questo tenant»: una per catalogo,
--      usate da apps/api/src/lib/scope/perimetro.ts. La regola è una sola: il perimetro, PIÙ ciò che il
--      tenant usa già, PIÙ le voci proprie. Una voce in uso non può sparire.
--
-- CHE COSA NON FA: non cancella e non sposta nessuna voce di catalogo.
--
-- COME SI COMPONE. Le professioni di ogni impresa ('*') più quelle del settore; le competenze che ESCO
-- chiede a quelle professioni (le essenziali, e le facoltative condivise da almeno due), più lingue,
-- competenze trasversali e competenze della piattaforma, meno un elenco breve di voci di altri settori.
-- Gli elenchi nascono da docs/piani/filtro-tipo-azienda_20270102/dati/ con genera_valori.py.
--
-- STATO «TRANSITORIO» (ADR-0046 §2): un tenant la cui versione non ha righe per uno schema vede quel
-- catalogo intero, come prima. Lo elenca docs/kb/tools/check_perimetro_tenant.py.
--
-- RITORNO: db/scripts/perimetro-tipo-azienda-ritorno.sql (toglie le righe 'COMPOSTO': il codice torna da
-- sé allo stato transitorio). Idempotente: porta a uno stato dichiarato.

-- ─── 1. gli elenchi ──────────────────────────────────────────────────────────────────────────────────
DROP TABLE IF EXISTS pg_temp._professioni;
CREATE TEMP TABLE _professioni (ambito text NOT NULL, uri text NOT NULL, etichetta text NOT NULL);
INSERT INTO _professioni (ambito, uri, etichetta) VALUES
  ('*', 'http://data.europa.eu/esco/occupation/6c3fd65e-2d24-47d8-bc22-9e93512bdcc2', 'chief executive officer'),
  ('*', 'http://data.europa.eu/esco/occupation/c64a6e4e-5b38-4f93-b26d-aded817aeaf3', 'chief operating officer'),
  ('*', 'http://data.europa.eu/esco/occupation/04f39bfa-bc03-4480-98bc-b18ce4fe4b4b', 'accounting manager'),
  ('*', 'http://data.europa.eu/esco/occupation/44e0c015-309d-4f67-98a3-1e036966ed7f', 'budget manager'),
  ('*', 'http://data.europa.eu/esco/occupation/3e1a2f3c-20d6-4d33-aa6f-63cd2a32698d', 'corporate treasurer'),
  ('*', 'http://data.europa.eu/esco/occupation/30f3ea93-882a-4525-841c-1d5b4b64076f', 'financial manager'),
  ('*', 'http://data.europa.eu/esco/occupation/a14e96a7-6c4d-4d69-8c6f-7ccadf77bac5', 'corporate training manager'),
  ('*', 'http://data.europa.eu/esco/occupation/96e88e86-f2c7-42e6-a2b2-17e4f08d4ee0', 'employee volunteering programme coordinator'),
  ('*', 'http://data.europa.eu/esco/occupation/949ab84f-5d76-4139-a568-45691b7ebc53', 'equality and inclusion manager'),
  ('*', 'http://data.europa.eu/esco/occupation/f605bcd2-90b6-45a0-a558-d05016d68a77', 'human resources manager'),
  ('*', 'http://data.europa.eu/esco/occupation/a6e8a6bf-9209-4d19-a131-a8b6431e0f75', 'talent acquisition manager'),
  ('*', 'http://data.europa.eu/esco/occupation/0917ab6b-18a8-4cfd-8e7a-843b88cf9457', 'branch manager'),
  ('*', 'http://data.europa.eu/esco/occupation/544cd9cf-e2ee-4ac0-8a02-7147af6b97d7', 'business manager'),
  ('*', 'http://data.europa.eu/esco/occupation/b1ed68f8-8d51-4bcc-8825-bd554859480f', 'director of compliance and information security'),
  ('*', 'http://data.europa.eu/esco/occupation/64e38ce7-3901-4261-bfee-77c7a77397f2', 'policy manager'),
  ('*', 'http://data.europa.eu/esco/occupation/91f93dc4-1b71-4053-b6fb-c579ec19303a', 'procurement department manager'),
  ('*', 'http://data.europa.eu/esco/occupation/c94f3565-d987-431f-a46b-6f4e018e0bd7', 'programme manager'),
  ('*', 'http://data.europa.eu/esco/occupation/4f49df98-98b8-4a9e-98ad-9c5557817eba', 'strategic planning manager'),
  ('*', 'http://data.europa.eu/esco/occupation/2cf2b905-3308-4b5d-8e8d-633fc7a3f3ce', 'sustainability manager'),
  ('*', 'http://data.europa.eu/esco/occupation/3c136897-4e0e-41ef-bb57-d8152323b93a', 'business service manager'),
  ('*', 'http://data.europa.eu/esco/occupation/1313aeea-63a9-4b4d-82d1-dbe00ff9ed10', 'corporate social responsibility manager'),
  ('*', 'http://data.europa.eu/esco/occupation/94e0bedd-e56e-42be-a5a4-b74a260f437c', 'department manager'),
  ('*', 'http://data.europa.eu/esco/occupation/b42c5ed4-c6e4-4694-934f-96127719cc43', 'facilities manager'),
  ('*', 'http://data.europa.eu/esco/occupation/bea99fea-0383-4c63-b944-70d4799de2c5', 'project manager'),
  ('*', 'http://data.europa.eu/esco/occupation/109e0a5d-203d-4af6-8f70-692111335ec3', 'quality services manager'),
  ('*', 'http://data.europa.eu/esco/occupation/e9507d34-c70f-474f-a4a3-d2cbfe50f6e9', 'security manager'),
  ('*', 'http://data.europa.eu/esco/occupation/53a362a4-4c83-4ce2-837f-d1faba4cd247', 'bid manager'),
  ('*', 'http://data.europa.eu/esco/occupation/dab60fc6-c16e-4de7-b969-b323784f5a49', 'category manager'),
  ('*', 'http://data.europa.eu/esco/occupation/0ddbf393-38f1-4c22-b14c-fe775008f321', 'chief marketing officer'),
  ('*', 'http://data.europa.eu/esco/occupation/2d3d7188-47ab-49b9-9045-e452d9db06f1', 'commercial director'),
  ('*', 'http://data.europa.eu/esco/occupation/dc97adbe-f807-4ad8-8f3c-c24b3416cdef', 'digital marketing manager'),
  ('*', 'http://data.europa.eu/esco/occupation/6fcf4638-e7c7-4978-9302-9a7b63a3d57c', 'marketing manager'),
  ('*', 'http://data.europa.eu/esco/occupation/1dd7c3cb-2d58-4dad-ae15-c9081174ab7e', 'online sales channel manager'),
  ('*', 'http://data.europa.eu/esco/occupation/d954fd71-0e2f-4cf9-85f0-c040fa6cbda9', 'promotion manager'),
  ('*', 'http://data.europa.eu/esco/occupation/a7594892-ff23-4e2a-aedf-2f967ebca15c', 'sales manager'),
  ('*', 'http://data.europa.eu/esco/occupation/4ebf2dae-c326-4627-befe-fbc91410f432', 'advertising manager'),
  ('*', 'http://data.europa.eu/esco/occupation/cd7b838c-51f6-41ec-9067-bb974c0f991b', 'communication manager'),
  ('*', 'http://data.europa.eu/esco/occupation/6cc19251-763b-4de1-b4f7-526c9ff732d2', 'public relations manager'),
  ('*', 'http://data.europa.eu/esco/occupation/8a0afc76-4a09-449a-9e7b-a33495889f95', 'chief product officer'),
  ('*', 'http://data.europa.eu/esco/occupation/9f1d546b-1b4e-4b64-97e8-600fc502304b', 'innovation officer'),
  ('*', 'http://data.europa.eu/esco/occupation/9f508305-80ce-4111-8722-f2c9b4a44890', 'product manager'),
  ('*', 'http://data.europa.eu/esco/occupation/c02ee787-c30b-4f0d-9d7f-6eb36fc44a5d', 'research manager'),
  ('*', 'http://data.europa.eu/esco/occupation/377865f0-c327-4599-8c7e-d428c6588edf', 'purchasing manager'),
  ('*', 'http://data.europa.eu/esco/occupation/9f12704c-5e6c-47b0-a866-3b92663e6a4b', 'resource manager'),
  ('*', 'http://data.europa.eu/esco/occupation/5fd2980e-22c4-4ace-a394-190c76f4f539', 'ICT documentation manager'),
  ('*', 'http://data.europa.eu/esco/occupation/c90e5009-37f2-4dcd-aea2-362fc817bc98', 'ICT environmental manager'),
  ('*', 'http://data.europa.eu/esco/occupation/810e5e67-acd5-499a-b307-cf5bea330859', 'ICT information and knowledge manager'),
  ('*', 'http://data.europa.eu/esco/occupation/f0ca39a8-1e30-487c-95f9-ef2d5e734adc', 'ICT operations manager'),
  ('*', 'http://data.europa.eu/esco/occupation/a79170ad-0b7b-4697-864f-1748359aa10a', 'ICT product manager'),
  ('*', 'http://data.europa.eu/esco/occupation/8b6388a4-4904-471b-9331-d3b1211f5525', 'ICT project manager'),
  ('*', 'http://data.europa.eu/esco/occupation/e8bbc7fd-cfa2-406f-a664-57e5024cfbc5', 'ICT vendor relationship manager'),
  ('*', 'http://data.europa.eu/esco/occupation/e297ec12-4712-40a4-ad98-ba004cacb205', 'chief data officer'),
  ('*', 'http://data.europa.eu/esco/occupation/82f90e87-de92-4678-adae-61d3e5f7e1e4', 'chief information officer'),
  ('*', 'http://data.europa.eu/esco/occupation/7b1b5da8-573a-49bb-a38e-68725a949f4f', 'chief technology officer'),
  ('*', 'http://data.europa.eu/esco/occupation/719f101d-1866-49d3-8d5c-2256f606a8b9', 'digital transformation manager'),
  ('*', 'http://data.europa.eu/esco/occupation/f31f487b-4ce2-40f3-90e8-7d0011b4ef1d', 'software manager'),
  ('*', 'http://data.europa.eu/esco/occupation/3ce4691e-ecea-4278-939e-b89ab01087b8', 'telecommunications manager'),
  ('*', 'http://data.europa.eu/esco/occupation/ef5b17a5-3ca8-4965-bd3d-61c4aca490d1', 'document management officer'),
  ('*', 'http://data.europa.eu/esco/occupation/d2ff134e-b41a-4fa3-aceb-1b9f5f5cf015', 'legal service manager'),
  ('*', 'http://data.europa.eu/esco/occupation/bcc2c1db-f969-4355-bebf-4878ff6c2a94', 'service manager'),
  ('*', 'http://data.europa.eu/esco/occupation/fb022de4-920a-4eb0-80f9-fbb8ecfc36b1', 'archive manager'),
  ('*', 'http://data.europa.eu/esco/occupation/dd25a2b0-add0-4ae2-bd85-bb644e0d0c39', 'call centre manager'),
  ('*', 'http://data.europa.eu/esco/occupation/f5166c6b-3467-4fc4-9343-d12e870d9def', 'contact centre manager'),
  ('*', 'http://data.europa.eu/esco/occupation/ac8b3cd1-a127-4e6a-8208-5cfcf7111955', 'statistician'),
  ('*', 'http://data.europa.eu/esco/occupation/c5d36eef-df20-47a8-a332-5b4358fa83e3', 'telecommunications analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/69bcbb0a-8d80-4ecd-b0a4-9adea2a40de2', 'graphic designer'),
  ('*', 'http://data.europa.eu/esco/occupation/30ed83ba-cc89-4d9f-a59d-5c783c1da56e', 'web designer'),
  ('*', 'http://data.europa.eu/esco/occupation/789517fb-95ee-43d1-9530-c2860be1a439', 'health and safety officer'),
  ('*', 'http://data.europa.eu/esco/occupation/9e657046-67ce-4e16-ab2e-ddb918638910', 'ICT trainer'),
  ('*', 'http://data.europa.eu/esco/occupation/ec5b72d1-0206-4179-9abd-570c66bc44b9', 'e-learning developer'),
  ('*', 'http://data.europa.eu/esco/occupation/a9c30651-ccbc-4a80-900c-7880615cdf6e', 'instructional designer'),
  ('*', 'http://data.europa.eu/esco/occupation/eda0d957-3c3c-4139-b89a-a18bc9e18897', 'accountant'),
  ('*', 'http://data.europa.eu/esco/occupation/caafca69-9faa-4850-8930-a3fa07fea4e6', 'accounting analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/cd4f41a5-87a6-4b3c-8ee3-14e6f457c365', 'audit supervisor'),
  ('*', 'http://data.europa.eu/esco/occupation/4e4a291d-1d38-4c5a-812a-5827d0691b11', 'budget analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/84871c2a-abd1-45eb-b03a-65e51a26fd84', 'cost analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/1ad59946-d13e-441e-9b36-56e1df055e21', 'financial auditor'),
  ('*', 'http://data.europa.eu/esco/occupation/5e5b1b61-1351-4d3b-a293-deb3661715dd', 'financial controller'),
  ('*', 'http://data.europa.eu/esco/occupation/59c22779-4d89-4bc9-ba8b-d64bea236723', 'tax advisor'),
  ('*', 'http://data.europa.eu/esco/occupation/4c715719-3c3f-4058-ba00-9b2ef34848e8', 'investor relations manager'),
  ('*', 'http://data.europa.eu/esco/occupation/b09acdda-6680-49d1-a411-129610ee3bc0', 'risk manager'),
  ('*', 'http://data.europa.eu/esco/occupation/8d586ee9-0ab1-4155-a3b0-2ca786c8e48c', 'financial analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/60082a99-d8ef-4e84-9290-78902681b6ed', 'business analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/6a29d804-f775-446c-bec7-35fc4e28ac97', 'business consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/207d7b18-6540-432e-8aa6-785ed434572f', 'business intelligence manager'),
  ('*', 'http://data.europa.eu/esco/occupation/a330b100-e651-4db1-bcf0-e9cbc025c614', 'process officer'),
  ('*', 'http://data.europa.eu/esco/occupation/1fce1be0-bf52-449b-9a2b-3f2cc710290a', 'compensation analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/d3e32e5e-7f24-48e3-b939-e4f800eb62fb', 'human resources officer'),
  ('*', 'http://data.europa.eu/esco/occupation/20b9f370-6b56-4679-8c06-c23b866a5bd0', 'labour relations officer'),
  ('*', 'http://data.europa.eu/esco/occupation/6d03eaef-1ce5-4a1e-bb41-0908e1af1b65', 'occupational analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/068370e0-9c27-4814-87d0-44fbb3140815', 'recruitment consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/d9612966-e295-4d81-ba2b-9f36bad0b392', 'business coach'),
  ('*', 'http://data.europa.eu/esco/occupation/0ba06640-e0ac-4911-9e43-289a8e41651e', 'corporate trainer'),
  ('*', 'http://data.europa.eu/esco/occupation/b1ab3572-fa2f-4624-8eac-3c3d986d237b', 'advertising copywriter'),
  ('*', 'http://data.europa.eu/esco/occupation/b55718eb-e8ff-4485-8ad0-bbac32cbd77b', 'advertising media planner'),
  ('*', 'http://data.europa.eu/esco/occupation/e01719f4-d7dd-42fe-b504-93128520f84a', 'advertising specialist'),
  ('*', 'http://data.europa.eu/esco/occupation/de80bbf0-447d-4a6a-845a-fdba4e0dc30c', 'brand manager'),
  ('*', 'http://data.europa.eu/esco/occupation/b76178c0-a03a-4793-b079-1e61e636c521', 'business developer'),
  ('*', 'http://data.europa.eu/esco/occupation/725090a7-9943-4dae-8079-a6999d21ddba', 'client relations manager'),
  ('*', 'http://data.europa.eu/esco/occupation/d2db926b-8b14-4686-9c98-fb0dc3a38cbb', 'creative director'),
  ('*', 'http://data.europa.eu/esco/occupation/9c9752b7-3e3b-4a08-8553-b63a013f8072', 'customer experience manager'),
  ('*', 'http://data.europa.eu/esco/occupation/586fe133-1987-41f4-b89a-f39d4bc58e1e', 'eBusiness manager'),
  ('*', 'http://data.europa.eu/esco/occupation/133ab775-f08d-4bc7-8629-89d286180f4e', 'employer branding manager'),
  ('*', 'http://data.europa.eu/esco/occupation/66fb9704-0d56-4673-8e69-7823816b73e1', 'market research analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/47e81c7f-2d04-4a60-a8ff-9913c36d8344', 'marketing assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/356227b9-2263-4dbd-81e9-7dfc6d3f3af7', 'online marketer'),
  ('*', 'http://data.europa.eu/esco/occupation/e16c2422-1323-4d8a-bd0f-c7584de70be1', 'pricing specialist'),
  ('*', 'http://data.europa.eu/esco/occupation/e5a63940-57d3-4065-8713-74b4e2c93063', 'product and services manager'),
  ('*', 'http://data.europa.eu/esco/occupation/21af40bb-2ae3-4fc7-9b28-d2cdd8308912', 'promotion assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/4791e217-d607-40d5-9f84-df1d0a071cbc', 'marketeer'),
  ('*', 'http://data.europa.eu/esco/occupation/137b1d11-c4bc-4016-89ba-45345d4c71f0', 'online community manager'),
  ('*', 'http://data.europa.eu/esco/occupation/9e285322-2cfa-430f-9b66-41be57d698e2', 'public affairs consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/c0489e22-6a1b-4e52-974a-eb71bbb42134', 'public relations officer'),
  ('*', 'http://data.europa.eu/esco/occupation/b89ba3a8-f03a-46b8-ac54-c87d7204aad0', 'spokesperson'),
  ('*', 'http://data.europa.eu/esco/occupation/89b85c45-ddc7-4fe1-be5a-d3db2be11f3b', 'ICT account manager'),
  ('*', 'http://data.europa.eu/esco/occupation/4b3201cb-ffc5-4f61-9fc3-5c0f0038fa5f', 'ICT business analysis manager'),
  ('*', 'http://data.europa.eu/esco/occupation/fe0fa514-b48d-4a53-9757-a283c0baacf0', 'ICT business analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/b1c80369-067e-4041-84c8-dbe65640a5d8', 'ICT consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/6e92d4b5-3167-4166-802f-da7753951a31', 'ICT research consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/a6a0b60f-08da-4faa-bf54-942987efb471', 'ICT system analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/e1c72b5f-4c5c-487c-a6df-e84b64a51dae', 'ICT system architect'),
  ('*', 'http://data.europa.eu/esco/occupation/a7c1d23d-aeca-4bee-9a08-5993ed98b135', 'ICT system developer'),
  ('*', 'http://data.europa.eu/esco/occupation/bd9d395a-d587-45c6-8d72-ceef226df9e1', 'ICT system integration consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/cdd3d773-75a4-4f35-bd1d-1ac720afcf9d', 'IT auditor'),
  ('*', 'http://data.europa.eu/esco/occupation/d3edb8f8-3a06-47a0-8fb9-9b212c006aa2', 'data analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/2079755f-d809-49e6-8037-4de6180e54c0', 'data engineer'),
  ('*', 'http://data.europa.eu/esco/occupation/258e46f9-0075-4a2e-adae-1ff0477e0f30', 'data scientist'),
  ('*', 'http://data.europa.eu/esco/occupation/2bef94db-0088-4507-982a-2ca717529adb', 'enterprise architect'),
  ('*', 'http://data.europa.eu/esco/occupation/22987b58-dbfa-4ecd-ae3f-82dd209255f6', 'green ICT consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/07e60525-1aad-4099-aaf3-2c7014c92212', 'integration engineer'),
  ('*', 'http://data.europa.eu/esco/occupation/faed411a-f920-4100-86a8-b877928b429c', 'user experience analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/35553663-deab-4d9a-bf22-15c1625d28e8', 'ICT intelligent systems designer'),
  ('*', 'http://data.europa.eu/esco/occupation/cc867bee-ab5c-427f-9244-f7a204d9574b', 'cloud DevOps engineer'),
  ('*', 'http://data.europa.eu/esco/occupation/2fb96c6c-8d0b-4ef0-b1ee-3e493305e4eb', 'cloud architect'),
  ('*', 'http://data.europa.eu/esco/occupation/349ee6f6-c295-4c38-9b98-48765b55280e', 'cloud engineer'),
  ('*', 'http://data.europa.eu/esco/occupation/781a6350-e686-45b9-b075-e4c8d5a05ff7', 'cloud software developer'),
  ('*', 'http://data.europa.eu/esco/occupation/04ba4d6c-957d-417f-bf63-5b9e015a9f86', 'software analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/d0aa0792-4345-474b-9365-686cf4869d2e', 'software architect'),
  ('*', 'http://data.europa.eu/esco/occupation/f2b15a0e-e65a-438a-affb-29b9d50b77d1', 'software developer'),
  ('*', 'http://data.europa.eu/esco/occupation/866c7813-2c03-47d7-9bdc-192cfbace57c', 'user interface developer'),
  ('*', 'http://data.europa.eu/esco/occupation/092fdeeb-a76f-4ed2-b248-90fd6eaaffef', 'search engine optimisation expert'),
  ('*', 'http://data.europa.eu/esco/occupation/96e20037-0a25-4bf6-a25e-808d1605d890', 'user interface designer'),
  ('*', 'http://data.europa.eu/esco/occupation/a74f6c51-37e5-423e-aa5b-044e98663027', 'web content manager'),
  ('*', 'http://data.europa.eu/esco/occupation/c40a2919-48a9-40ea-b506-1f34f693496d', 'web developer'),
  ('*', 'http://data.europa.eu/esco/occupation/456ed487-02f2-45c9-9213-d0fd8e9a069d', 'ICT application configurator'),
  ('*', 'http://data.europa.eu/esco/occupation/bd272aee-adc9-4a06-a15c-a73b4b4a46a7', 'ICT application developer'),
  ('*', 'http://data.europa.eu/esco/occupation/cc325a8f-702e-4bf0-893f-5b5d456475ad', 'cloud identity manager'),
  ('*', 'http://data.europa.eu/esco/occupation/2ed56c3f-61d6-4f7e-9ef8-8849eb102e4c', 'mobile application developer'),
  ('*', 'http://data.europa.eu/esco/occupation/50af07f0-7a75-424e-a66d-5a9deea10f4c', 'ICT accessibility tester'),
  ('*', 'http://data.europa.eu/esco/occupation/76a1a76c-b014-4600-8901-56cb936de7ed', 'ICT auditor manager'),
  ('*', 'http://data.europa.eu/esco/occupation/3b1ea27c-781c-41eb-821f-214285260dd2', 'ICT change and configuration manager'),
  ('*', 'http://data.europa.eu/esco/occupation/102e75c8-3b47-4964-9b47-30a980aed25c', 'ICT disaster recovery analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/731f38f1-b08f-4dd5-a25e-f8627c038273', 'ICT integration tester'),
  ('*', 'http://data.europa.eu/esco/occupation/a28dff76-74df-46ee-929f-d1fffbb63cd7', 'ICT quality assurance manager'),
  ('*', 'http://data.europa.eu/esco/occupation/52d5edc9-7902-4cd3-8b06-6bd77c98d440', 'ICT system tester'),
  ('*', 'http://data.europa.eu/esco/occupation/0ab5c12c-c1c1-4772-8345-aa287d0e391d', 'ICT test analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/5f50290d-f520-4a69-85c7-1390d2a4a8b6', 'ICT usability tester'),
  ('*', 'http://data.europa.eu/esco/occupation/7086d0ca-1e77-4690-89c9-7ed1a0478fa3', 'data quality specialist'),
  ('*', 'http://data.europa.eu/esco/occupation/106f79e4-6264-45f1-9e7a-297435cd684b', 'software tester'),
  ('*', 'http://data.europa.eu/esco/occupation/1562c7a3-c7d9-419d-b9b6-db26610bcf84', 'data warehouse designer'),
  ('*', 'http://data.europa.eu/esco/occupation/8c57af09-719c-42b3-be40-6ed4946236cc', 'database administrator'),
  ('*', 'http://data.europa.eu/esco/occupation/8d9ec84d-cf2d-4179-87bc-335cda54a427', 'database designer'),
  ('*', 'http://data.europa.eu/esco/occupation/b11e1742-5e28-4270-b081-b0193d85ee7d', 'database developer'),
  ('*', 'http://data.europa.eu/esco/occupation/3d190639-90f8-4402-b1b3-a104a17e0d67', 'database integrator'),
  ('*', 'http://data.europa.eu/esco/occupation/81480b40-a318-47f3-9b2c-56b69ed67d95', 'ICT network administrator'),
  ('*', 'http://data.europa.eu/esco/occupation/9e2e6e1e-363b-4e1b-a673-7bc0f7343300', 'ICT system administrator'),
  ('*', 'http://data.europa.eu/esco/occupation/98c3d8f8-e3a8-49b7-9e58-236f25a6f6a0', 'system configurator'),
  ('*', 'http://data.europa.eu/esco/occupation/4543bf7b-8ffb-4ade-88b9-58da34366f04', 'ICT capacity planner'),
  ('*', 'http://data.europa.eu/esco/occupation/e0b544dd-b621-4126-a55e-054af25c6ea0', 'ICT network architect'),
  ('*', 'http://data.europa.eu/esco/occupation/cf2b03cd-feb7-4f47-90f6-ff1ed6016d3d', 'ICT network engineer'),
  ('*', 'http://data.europa.eu/esco/occupation/a99b38bc-6e71-4bef-b127-0f2b5e357815', 'ICT resilience manager'),
  ('*', 'http://data.europa.eu/esco/occupation/0464b062-cea6-4164-b10d-956c61956ae7', 'ICT security administrator'),
  ('*', 'http://data.europa.eu/esco/occupation/276ba420-ef09-4a0e-b215-2c2e2f80ad28', 'chief ICT security officer'),
  ('*', 'http://data.europa.eu/esco/occupation/0c448a27-10ec-43ba-b880-d9938bade424', 'digital forensics expert'),
  ('*', 'http://data.europa.eu/esco/occupation/76ef0a87-6afe-4560-b5d0-9a086abe45c5', 'ethical hacker'),
  ('*', 'http://data.europa.eu/esco/occupation/812c217d-32b7-4f6a-9faf-993d3577ac7f', 'knowledge engineer'),
  ('*', 'http://data.europa.eu/esco/occupation/0ce5a9f4-e00a-4bbe-b255-3c63407167a4', 'ICT security consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/7754d570-9519-48c2-b1c9-8e165f8bca0f', 'ICT security manager'),
  ('*', 'http://data.europa.eu/esco/occupation/fdfce14e-992d-4ff4-9f9d-7a353c75654e', 'corporate lawyer'),
  ('*', 'http://data.europa.eu/esco/occupation/2c9939ef-ebab-4111-8f27-605ae8782791', 'contract manager'),
  ('*', 'http://data.europa.eu/esco/occupation/1619d7f3-7d95-407c-a20e-47745bfcde73', 'data protection officer'),
  ('*', 'http://data.europa.eu/esco/occupation/31854d78-3615-43a4-aa3a-c597ecb20ceb', 'legal consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/779d13be-60b4-48f3-a339-fe483be96c7f', 'regulatory affairs manager'),
  ('*', 'http://data.europa.eu/esco/occupation/3765a20d-5160-4e8f-82f1-ad7872b9db24', 'information manager'),
  ('*', 'http://data.europa.eu/esco/occupation/8cb59bc4-1f39-477e-beea-effed12d186c', 'technical communicator'),
  ('*', 'http://data.europa.eu/esco/occupation/1a07bd7d-2e1d-4930-a84a-1a442b8f2a44', 'translator'),
  ('*', 'http://data.europa.eu/esco/occupation/bfe142b9-a049-4d41-89c4-fd2f34ac56b6', 'accounting assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/c3aae59e-1441-4b3e-bdd1-6da50dc7cf42', 'bookkeeper'),
  ('*', 'http://data.europa.eu/esco/occupation/d2e63d7e-2605-4af1-bb7d-b1ed9ad08825', 'statistical assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/bb95ef58-9139-4967-bfc1-da8386a4e672', 'ICT buyer'),
  ('*', 'http://data.europa.eu/esco/occupation/dbdc9f7b-31c6-4f21-a9c5-48253bb69c08', 'purchase planner'),
  ('*', 'http://data.europa.eu/esco/occupation/29fa406d-de89-4515-be8d-0fe7bda993f1', 'purchaser'),
  ('*', 'http://data.europa.eu/esco/occupation/1b38a27d-ef98-4d9f-b1b2-8c109bf47e79', 'event manager'),
  ('*', 'http://data.europa.eu/esco/occupation/42a96d07-1e1d-49ae-9399-c1f4be27ddea', 'employment agent'),
  ('*', 'http://data.europa.eu/esco/occupation/5a8835bf-65c7-48e3-ab2f-7ad98b3fdb59', 'intellectual property consultant'),
  ('*', 'http://data.europa.eu/esco/occupation/30ca97f4-a4fd-4189-a781-ac08f6b09b78', 'call centre analyst'),
  ('*', 'http://data.europa.eu/esco/occupation/580c98d4-fb97-4597-864c-54140f058f1b', 'call centre quality auditor'),
  ('*', 'http://data.europa.eu/esco/occupation/6aa78e46-ce22-421f-8a75-e915ac63c9d0', 'call centre supervisor'),
  ('*', 'http://data.europa.eu/esco/occupation/9d2aae3e-cbfe-409f-86cc-7cef9cd0435a', 'contact centre supervisor'),
  ('*', 'http://data.europa.eu/esco/occupation/af355ac4-dd89-44df-99a6-bba70202d6fe', 'data entry supervisor'),
  ('*', 'http://data.europa.eu/esco/occupation/6e6839b6-099c-4802-906e-7f2c8203ee69', 'office manager'),
  ('*', 'http://data.europa.eu/esco/occupation/0264b794-3771-47aa-a675-78bf13b62ee7', 'legal administrative assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/044d78cc-f62f-4532-83a5-8e04f2889652', 'administrative assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/2a04a1df-a3b9-403e-a245-e7f93fdddd44', 'executive assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/8cce40c1-4479-47e7-b5fc-c976631d919f', 'management assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/c9b2b0a7-0adc-4ca7-bf7c-dc95e18aeac7', 'procurement support officer'),
  ('*', 'http://data.europa.eu/esco/occupation/5ccb2c34-e860-43a5-9869-342487518115', 'project support officer'),
  ('*', 'http://data.europa.eu/esco/occupation/4a39fddb-17e7-4431-be03-613edab8d1c8', 'tax compliance officer'),
  ('*', 'http://data.europa.eu/esco/occupation/929ef41d-afd0-4d5a-b85b-69eab68fa368', 'legal assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/9729c0f3-c9bc-482e-ac59-a82ec3b67ba3', 'data centre operator'),
  ('*', 'http://data.europa.eu/esco/occupation/aaeec9a7-dc57-4485-890c-86b3eef735f9', 'ICT help desk agent'),
  ('*', 'http://data.europa.eu/esco/occupation/1242d99a-47f1-4a62-b884-33746db8a6ca', 'ICT help desk manager'),
  ('*', 'http://data.europa.eu/esco/occupation/a44a1dc5-be08-4840-8bd5-770c4ac1ca6d', 'ICT security technician'),
  ('*', 'http://data.europa.eu/esco/occupation/3e7bf729-4442-4b9f-ad5e-83111963795c', 'ICT technician'),
  ('*', 'http://data.europa.eu/esco/occupation/64c7d461-152c-477f-a8e2-c2c537e9d617', 'ICT network technician'),
  ('*', 'http://data.europa.eu/esco/occupation/dc8ef7da-d2c0-4474-96a0-6d0385eeec1e', 'webmaster'),
  ('*', 'http://data.europa.eu/esco/occupation/6c999fc7-c6b7-4ef3-a4b9-af124a1783a2', 'office clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/5ac377d2-e1d0-4911-a299-b4ef2782a0ba', 'secretary'),
  ('*', 'http://data.europa.eu/esco/occupation/22f86890-f68b-402f-a711-3e6df4913271', 'typist'),
  ('*', 'http://data.europa.eu/esco/occupation/6353b3e8-e8f2-4ecb-b230-186927139892', 'data entry clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/b7b75eb6-34bc-462d-b412-eed393cc1397', 'customer contact centre information clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/fde97584-d8e3-413e-a662-511c9055357e', 'live chat operator'),
  ('*', 'http://data.europa.eu/esco/occupation/0bf68df5-e808-4c27-abf2-6f85440f2d7f', 'telephone switchboard operator'),
  ('*', 'http://data.europa.eu/esco/occupation/13d1b2b4-99dd-44da-9734-c9f74bae18f7', 'customer service representative'),
  ('*', 'http://data.europa.eu/esco/occupation/f7b04542-d8c7-42db-8475-e63b507cce82', 'receptionist'),
  ('*', 'http://data.europa.eu/esco/occupation/7843a4c6-a9f6-4095-94b9-45b384d4bd57', 'market research interviewer'),
  ('*', 'http://data.europa.eu/esco/occupation/bafbc672-0ad9-41af-9de8-db0c91a24f9b', 'billing clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/5c1eba1e-7820-4287-9746-4c5906320100', 'sales support assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/1f665529-96e9-46c1-99f4-9ffbf9ffa036', 'auditing clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/b2e81332-0972-4e0f-9a4d-1d15c9c9513b', 'back office specialist'),
  ('*', 'http://data.europa.eu/esco/occupation/ade351da-7bda-424e-8682-bbdcab2a25be', 'payroll clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/511f366c-ba41-4826-9622-8cda6d6e3b91', 'mail clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/f8f34041-3640-41a9-852e-c5a7574de780', 'proofreader'),
  ('*', 'http://data.europa.eu/esco/occupation/9ab0f0db-1128-4050-becd-b09db5eabdaa', 'file clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/d8ed1703-9c03-4ea0-83cc-b6169bc54ffd', 'human resources assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/54cba39a-5bb8-4e4c-89cd-d6097d3c6c3a', 'advertising assistant'),
  ('*', 'http://data.europa.eu/esco/occupation/c8505fa5-0a33-4143-bd87-f24f569e8813', 'foreign language correspondence clerk'),
  ('*', 'http://data.europa.eu/esco/occupation/31808988-fc0a-4bc3-9e47-27216d6759f5', 'security guard'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/b680251e-b3c7-4029-9849-66a95081801c', 'bank treasurer'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/c530b0ee-46f8-40fb-818c-d9b44b891cb9', 'banking products manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/73856e9e-eca2-44c2-bb3c-aaedf4b25979', 'insurance product manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/754ce08f-b4d9-4b9c-b9d2-06f15258a3ce', 'bank manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/d0e85fe6-78e3-4218-b21a-99b75438b775', 'brokerage firm director'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/45a28fe1-30a4-4175-af19-e451ada60858', 'credit union manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/594170bc-5663-40b0-97ef-c9f1ad51b2a0', 'insurance agency manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/942211c1-b534-4a14-ae85-38ea44c2d14b', 'insurance claims manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/ceda53cd-3f1f-425b-bd1b-c4fa17254680', 'pension scheme manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/068c2787-58ff-468e-bbb6-c4e5dd6ee482', 'actuarial consultant'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/78faf623-2543-43a5-acb2-3c43a22d36e4', 'blockchain architect'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/24135b84-cbdd-4d42-9ed2-02fd982d15b2', 'blockchain developer'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/d9723f33-7faf-4f8a-8a98-6b02d1e10f2b', 'bankruptcy trustee'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/dfa51b4d-0929-4885-b682-29e375c6b52c', 'dividend analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/a04eedcf-8424-475a-8dc5-f30a9da4b151', 'financial fraud examiner'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/50760da6-abc3-424c-b159-8ddf0818e016', 'business valuer'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/244a79eb-122b-4bee-8065-b4c39efce4ff', 'corporate investment banker'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/21de0f3b-a71a-4263-a9ba-90c5f3721b4d', 'financial planner'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/38d9c76b-1a7b-4d65-879b-733ae7e9364e', 'investment adviser'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/934c3572-37f4-4cdd-a4a4-017f5f7809e4', 'investment fund management assistant'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/b95bdbed-1e7e-482a-aa73-7bdbb3e36358', 'investment fund manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/0ecedad1-1144-45ff-83db-a3c4db393036', 'investment manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/7284ccbf-e2fd-4e2f-8bbf-bc54eab610d5', 'personal trust officer'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/de99886e-59e3-432d-ba53-9652dbe378d6', 'programme funding manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/4ed22a87-8478-4731-be11-5942eacb2e16', 'public funding advisor'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/d96de969-d43d-4082-8559-7fc35484a217', 'relationship banking manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/659b0ffd-337c-4a1f-82e3-2730812279de', 'venture capitalist'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/d2d451cc-e839-4192-be54-d7724814aa03', 'corporate banking manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/1e331638-3f66-4641-9c49-56a94235f94c', 'insurance rating analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/b7f47c25-bdf3-42fa-a68e-ad32754b2dba', 'investment analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/18d2b37a-9c31-4393-833e-bc2f7b1ce52a', 'mergers and acquisitions analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/276a4ff1-a67c-4677-9f20-dc85f1060e1b', 'middle office analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/076d23f3-a689-4f1a-8b55-ae870c9aaa85', 'securities analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/7a6ca615-a2bc-499d-8288-d186ce2594ea', 'financial risk analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/4ae470fc-bcf8-4704-abd5-e086ebb1552c', 'membership manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/56afc09a-75a0-49c7-a5cb-256df45d8f2d', 'economic adviser'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/99492920-e5a5-4dba-9e5a-93193147198c', 'economist'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/12ff7f9c-c5b5-4d4a-b585-c350dd1400eb', 'business economics researcher'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/b3e459a2-0103-4182-8882-c255d474a7ff', 'tax policy analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/e20eee17-4876-4f21-a0cb-5d7f40c63cd8', 'asset manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/c01cdf85-3ce0-4d12-ae86-e4e63493fafa', 'financial broker'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/60bc7374-9fa1-4bbd-b936-2676fca0bfb6', 'financial trader'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/fadb09c5-db84-4240-9fd6-68b4c0abeed5', 'foreign exchange broker'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/05a06850-d465-481e-9d68-792d4ad1da3e', 'foreign exchange trader'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/fc81b573-e0ea-4466-8560-c2bb278c314a', 'futures trader'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/c9839843-6cac-4564-8aa7-de4a5b9b62e1', 'mutual fund broker'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/c0463fbe-7914-48ac-84ec-abaee1a7f292', 'securities broker'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/4bc4170d-f4df-44e4-a3be-394242ae3017', 'securities trader'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/8a3498c7-470a-4067-b48e-f330d9b702e8', 'securities underwriter'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/8ec6b513-3d44-4e94-b187-d55734a587a4', 'stock broker'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/3b6d4443-4518-4fb3-ae44-188a958e328d', 'stock trader'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/5e4d156a-1f05-4b2c-b0f0-5abb82d52ed6', 'bank account manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/1a87e487-6761-4374-b6db-100ac5a9ad5a', 'credit adviser'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/075e4d25-74b3-46fb-9b6e-6b53cdb196e7', 'credit analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/32fafe2c-0099-4852-889e-46614ce9a9ae', 'credit manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/b3ce981c-5b32-4de2-8e53-502a6357b2bc', 'credit risk analyst'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/8e185c49-704e-49c0-8584-a7e0b618f628', 'loan officer'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/3f277813-3cab-4c5d-bfeb-613e449b31c5', 'mortgage broker'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/ab5a5073-453c-4a93-aff7-345a19f8b954', 'mortgage loan underwriter'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/160c1469-bbb6-48d3-b2a7-db8b30d724b5', 'actuarial assistant'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/2339733d-5a37-4031-b587-db28848e4958', 'foreclosure specialist'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/01a83071-6533-4675-b2da-f0c6d02669f5', 'insurance claims handler'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/a2b81132-2147-4c8e-b250-e6290ed906ea', 'insurance fraud investigator'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/e91bc34c-0c4f-4ac9-8e2f-8f337d75f9ca', 'loss adjuster'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/afc5a0f4-42e5-4bfb-910c-2b54b44f99c5', 'property appraiser'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/a198de8c-24b1-4002-982f-a57ae6d6c19c', 'insurance broker'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/7bcafcd7-3f35-4a72-849c-c92b334927fd', 'insurance risk consultant'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/e937449a-d9e0-4ab7-9ea5-4d3ac673be6d', 'insurance underwriter'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/4975c4cc-a89f-4ea8-82aa-501258dfb2f9', 'property insurance underwriter'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/0f5b4653-50b2-413a-826d-39d447480c21', 'real estate manager'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/cb60beab-7afb-4e99-8162-221abea68e6d', 'consumer rights advisor'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/6724e558-2d75-4116-a473-91a4c14d4c69', 'pensions administrator'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/0a3c2d5b-e1f9-4200-9288-62bf3fed3310', 'membership administrator'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/2ff9e53c-6e7f-42af-8d71-b5dd7f283089', 'bank teller'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/50a66df6-c141-4b4a-937a-d3bc55737ae3', 'debt collector'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/2d32bea0-dccd-4dc5-9ea9-c51c653a46ef', 'insurance collector'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/35fbb8cd-c044-49a1-850c-010481c99b4a', 'financial markets back office administrator'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/b7fc1cd1-0d6d-4e9e-8a9f-c3270201be81', 'foreign exchange cashier'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/9a39a143-d93c-4093-ba3b-47fb67ade318', 'insurance clerk'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/fd0801c9-809a-4cfd-98ed-6c5860c163f2', 'investment clerk'),
  ('FIN_BANKING', 'http://data.europa.eu/esco/occupation/84fabf82-4abf-4f41-99aa-55718a2e500b', 'tax clerk'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/50760da6-abc3-424c-b159-8ddf0818e016', 'business valuer'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/56afc09a-75a0-49c7-a5cb-256df45d8f2d', 'economic adviser'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/99492920-e5a5-4dba-9e5a-93193147198c', 'economist'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/12ff7f9c-c5b5-4d4a-b585-c350dd1400eb', 'business economics researcher'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/18d2b37a-9c31-4393-833e-bc2f7b1ce52a', 'mergers and acquisitions analyst'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/4ed22a87-8478-4731-be11-5942eacb2e16', 'public funding advisor'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/de99886e-59e3-432d-ba53-9652dbe378d6', 'programme funding manager'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/c9862fdd-53b7-4da9-b742-4302d704836c', 'lean manager'),
  ('MGMT_CONSULTING', 'http://data.europa.eu/esco/occupation/16605833-c196-48d7-a6f5-bbdebdc353df', 'ICT presales engineer');

DROP TABLE IF EXISTS pg_temp._altri_settori;
CREATE TEMP TABLE _altri_settori (uri text PRIMARY KEY, nome text NOT NULL);
INSERT INTO _altri_settori (uri, nome) VALUES
  ('http://data.europa.eu/esco/skill/a1eef0f4-133f-464a-a8f1-68fe3e8cc1b4', 'analisi dei dati sanitari'),
  ('http://data.europa.eu/esco/skill/48edcf6a-b225-477e-9cfe-6dc3c4f486a8', 'applicare la gestione dei rischi alle opere d’arte'),
  ('http://data.europa.eu/esco/skill/c1b4aa1e-bc42-49e4-952a-0cbd45f1d57b', 'banche dati di musei'),
  ('http://data.europa.eu/esco/skill/47ae7b24-3fe0-47e0-b0ea-825ebc10e18c', 'calcolare i livelli di acquisto delle materie prime'),
  ('http://data.europa.eu/esco/skill/cde9911c-f92e-4de1-811f-336e177ac4ce', 'chimica'),
  ('http://data.europa.eu/esco/skill/36359101-4488-4859-83a8-9600d9faf3f2', 'coinvolgere le comunità locali nella gestione delle aree naturali protette'),
  ('http://data.europa.eu/esco/skill/14f9a27c-d52e-4e3d-9819-e564d4ec3d71', 'collezioni d’arte'),
  ('http://data.europa.eu/esco/skill/bbfb0e36-807c-492f-bed2-267224ba7bc7', 'condurre ricerche sulla prevenzione dello spreco alimentare'),
  ('http://data.europa.eu/esco/skill/c72d6c85-9eeb-4584-ba1c-262581eeb741', 'consultare organizzatori di mostre'),
  ('http://data.europa.eu/esco/skill/344d8c63-0bc2-4a70-9fea-cfe3ca5a6ca0', 'controllare i parametri di lavorazione'),
  ('http://data.europa.eu/esco/skill/7abf5b24-8f18-49c5-a64b-5a5870a03a56', 'convertire scarabocchi in schizzi virtuali'),
  ('http://data.europa.eu/esco/skill/cbc00aa3-a700-4adf-8a1f-c30a22979490', 'creare script per la produzione artistica'),
  ('http://data.europa.eu/esco/skill/0cb35854-7d5e-4f88-83a4-64431cfe58ca', 'creare un piano di conservazione della collezione'),
  ('http://data.europa.eu/esco/skill/3936cc7d-d045-4eb0-b951-b862a072c0a2', 'definire indicatori per la riduzione dello spreco alimentare'),
  ('http://data.europa.eu/esco/skill/243ffeb4-3395-4e39-9cf0-695be5b142aa', 'diritto marittimo'),
  ('http://data.europa.eu/esco/skill/b52d040e-0f04-4ba5-8d1c-71db7dd7e8a6', 'documentare la collezione del museo'),
  ('http://data.europa.eu/esco/skill/6c2182f9-9068-42e8-8855-31252d62fbb0', 'ecoturismo'),
  ('http://data.europa.eu/esco/skill/7feca0cc-f0b3-470d-ba03-48c0f7cff286', 'educare al turismo sostenibile'),
  ('http://data.europa.eu/esco/skill/3edd4853-a8d2-4791-a5f0-af3a92f18245', 'elettromagnetismo'),
  ('http://data.europa.eu/esco/skill/8318ca1f-117e-4a21-a07a-5d7515a21035', 'fornire formazione sullo sviluppo e la gestione del turismo sostenibile'),
  ('http://data.europa.eu/esco/skill/52272cdd-7a52-4b88-a12b-7ca442c37f99', 'fornire informazioni sulla progettazione delle mostre'),
  ('http://data.europa.eu/esco/skill/dbc538a0-7d1d-4394-b2f6-8fae44a55d86', 'fornire osservazioni agli artisti'),
  ('http://data.europa.eu/esco/skill/351cd749-498c-4ed3-9e38-58fc9bbf8f0e', 'garantire la conformità alle norme in materia di inquinamento acustico'),
  ('http://data.europa.eu/esco/skill/6c8ed0d1-4fc9-41a6-9587-6dbc82cabfc3', 'gestione di collezioni'),
  ('http://data.europa.eu/esco/skill/d9d3eb78-a7c6-4076-9e19-df225af2ec62', 'gestire il bilancio del programma di riciclaggio dei rifiuti'),
  ('http://data.europa.eu/esco/skill/3a519990-ae6c-4c8b-a827-2bf96d949940', 'gestire la conservazione del patrimonio naturale e culturale'),
  ('http://data.europa.eu/esco/skill/772a9c72-abef-4333-9788-f4cb48ad8e08', 'individuare software per la gestione del magazzino'),
  ('http://data.europa.eu/esco/skill/bd08f332-a295-4a59-a13a-05b08ca3761b', 'installare monitor per il controllo dei processi'),
  ('http://data.europa.eu/esco/skill/f0ff6f10-cbb4-44c0-acd5-ed17046b1396', 'installare ripetitori di segnale'),
  ('http://data.europa.eu/esco/skill/8a753714-9a19-4418-9b37-77e79d72c705', 'integrare nuovi prodotti in produzione'),
  ('http://data.europa.eu/esco/skill/daea23cb-c46e-4dc7-b0ac-882ecff74f40', 'lavorare in modo indipendente per la preparazione di mostre'),
  ('http://data.europa.eu/esco/skill/20e7c937-a5e5-4a27-bb87-ddda5826f777', 'mantenere i contatti con i partner culturali'),
  ('http://data.europa.eu/esco/skill/209ec3e1-8738-4b09-8f5c-b1236bb2c019', 'mantenere le registrazioni scritte del carico'),
  ('http://data.europa.eu/esco/skill/6391d9ad-165e-4c42-80af-1b478db422e6', 'migliorare l''esperienza di viaggio dei clienti con la realtà aumentata'),
  ('http://data.europa.eu/esco/skill/e0475631-c151-4413-829c-cb5c76b83271', 'misurare la sostenibilità delle attività turistiche'),
  ('http://data.europa.eu/esco/skill/5f6fe86c-2b73-4116-9086-a38373bc9a0a', 'monitorare l’ambiente del museo'),
  ('http://data.europa.eu/esco/skill/6ab43249-d856-453b-9f45-37c3f8dae339', 'offrire una consulenza su prestiti di opere d’arte per esposizioni'),
  ('http://data.europa.eu/esco/skill/86065a19-7537-4bd5-b41c-7e0638d67b58', 'osservare norme di sicurezza in contesti industriali'),
  ('http://data.europa.eu/esco/skill/e9d6ebab-13ad-45ce-a955-fc3f1e56add8', 'pianificare misure di salvaguardia delle aree naturali protette'),
  ('http://data.europa.eu/esco/skill/c45848bc-33c6-45fa-b791-bc5b06c21b87', 'presentare una mostra'),
  ('http://data.europa.eu/esco/skill/1ca140f8-d8aa-4e02-8ddc-31cbf75dd7ae', 'principi delle microonde'),
  ('http://data.europa.eu/esco/skill/17924c75-45f4-4593-afac-eea0d51f04b5', 'procedure standard della difesa'),
  ('http://data.europa.eu/esco/skill/a507f45d-0894-4803-b1cd-9ca7f15c9299', 'processi degli articoli stampati'),
  ('http://data.europa.eu/esco/skill/5a214c90-0c40-49f6-b512-4ff3a7cfc135', 'progettazione della disposizione del negozio'),
  ('http://data.europa.eu/esco/skill/62f2caf5-9f94-43a6-ac1c-5962de81643f', 'promuovere esperienze di viaggio in realtà virtuale'),
  ('http://data.europa.eu/esco/skill/71a495fe-fd76-4a70-8d77-2ef99c5ce30d', 'requisiti degli imballaggi dei prodotti'),
  ('http://data.europa.eu/esco/skill/7f0f5ec6-6874-4428-97b4-a7e373410806', 'ricevere i curriculum degli attori'),
  ('http://data.europa.eu/esco/skill/75595bbd-e2f4-40b7-846f-27945e52ab7c', 'rispettare le differenze culturali nella preparazione di mostre'),
  ('http://data.europa.eu/esco/skill/0ff99f51-40d9-42f1-a1ec-377b2bb5e15f', 'rispettare le norme sulla sicurezza e sull’igiene insieme alla normativa rilevante in merito al tema alimentare'),
  ('http://data.europa.eu/esco/skill/26ed52cf-30ca-451e-9699-a6c04a30649f', 'saldare componenti elettronici'),
  ('http://data.europa.eu/esco/skill/8e5a3be5-8bbe-470e-8863-1be9539e0647', 'selezionare le opere d’arte dei membri del personale'),
  ('http://data.europa.eu/esco/skill/41ec47dd-08b3-464a-9c45-c706f3e74467', 'software industriali'),
  ('http://data.europa.eu/esco/skill/899e57b3-b1a6-44c6-95d8-faa058294366', 'sostenere il turismo comunitario'),
  ('http://data.europa.eu/esco/skill/761e1acc-d38b-4524-9890-6a119fb7e98c', 'sostenere il turismo locale'),
  ('http://data.europa.eu/esco/skill/397afe57-de4d-4db6-a889-cc1de4cac0a1', 'stabilire standard elevati di gestione delle collezioni'),
  ('http://data.europa.eu/esco/skill/db27065e-3c06-4f89-aa55-48fd87dabf82', 'studiare una collezione'),
  ('http://data.europa.eu/esco/skill/37236b8f-0fdc-43eb-bcd3-f4f11864da5a', 'supervisionare gli spostamenti di artefatti'),
  ('http://data.europa.eu/esco/skill/7a6f50a7-d876-461a-8336-f85a01af4c5f', 'supervisionare il controllo di qualità delle giacenze'),
  ('http://data.europa.eu/esco/skill/dff0087d-25e4-40bf-979e-32fdf2445438', 'sviluppare strategie di riduzione dello spreco alimentare'),
  ('http://data.europa.eu/esco/skill/273eb12c-7c34-41d2-afd2-c0222bf853bc', 'sviluppare un quadro artistico'),
  ('http://data.europa.eu/esco/skill/397c14d5-42e0-4c85-8376-4c70b5a90bcf', 'tecniche di conservazione'),
  ('http://data.europa.eu/esco/skill/ee1417ac-4e9a-4102-b89a-528ab4ffba13', 'teoria dell’elettronica analogica'),
  ('http://data.europa.eu/esco/skill/5944cee9-763e-4b08-99e4-f514bdde14a6', 'tipi di rifiuti pericolosi'),
  ('http://data.europa.eu/esco/skill/6561c8e7-3851-4878-bcf4-d2ffd63d835e', 'usare manuali di riparazione'),
  ('http://data.europa.eu/esco/skill/24f4993f-9d86-42d1-8671-b6ec8b728956', 'utilizzare i codici per comunicare con i tassisti'),
  ('http://data.europa.eu/esco/skill/5284ecee-93dd-4145-a3c0-584af836c69e', 'utilizzare piattaforme di e-tourism'),
  ('http://data.europa.eu/esco/skill/33f39236-ab8c-4554-b80c-ca506cafde45', 'valutare l’impatto del programma di lavoro sociale');

DROP TABLE IF EXISTS pg_temp._trasversali;
CREATE TEMP TABLE _trasversali (uri text PRIMARY KEY, nome text NOT NULL);
INSERT INTO _trasversali (uri, nome) VALUES
  ('http://data.europa.eu/esco/skill/05aa7c09-46e7-433f-a81b-92841f4551e7', 'accettare critiche e indicazioni'),
  ('http://data.europa.eu/esco/skill/f90d4810-8bac-4e5e-b870-3e35a4138ff7', 'accettare le proprie responsabilità'),
  ('http://data.europa.eu/esco/skill/f34ee429-b36d-49f9-a927-80b67a467cc8', 'adattarsi a ruoli diversi'),
  ('http://data.europa.eu/esco/skill/49de9958-2aa4-4eef-a89d-fe5d5bcd28c4', 'adattarsi al cambiamento'),
  ('http://data.europa.eu/esco/skill/88f2ee42-01c8-4390-a108-e733cecaaa77', 'agire discretamente'),
  ('http://data.europa.eu/esco/skill/72b5b695-fe1c-4b21-97e4-fa3a680cab2e', 'applicare i sistemi di gestione della qualità'),
  ('http://data.europa.eu/esco/skill/2da73273-67ce-4a5d-b890-491491bac073', 'attuare obiettivi a breve termine'),
  ('http://data.europa.eu/esco/skill/c983dbc8-8b2e-4f7e-aa66-f9042a898ea8', 'combinare molteplici campi di conoscenze'),
  ('http://data.europa.eu/esco/skill/199f7919-5114-41b6-b6a5-41e0e4896ec1', 'comportarsi in modo responsabile'),
  ('http://data.europa.eu/esco/skill/b00e948c-19be-4951-8cff-60f88f1046e9', 'delegare le attività'),
  ('http://data.europa.eu/esco/skill/bcf002ce-90f8-42e5-ac1b-5dba208639b0', 'dimostrare affidabilità'),
  ('http://data.europa.eu/esco/skill/c10d5d87-36cf-42f5-8a12-e560fb5f4af8', 'dimostrare competenze a livello interculturale'),
  ('http://data.europa.eu/esco/skill/429062f1-a958-43ea-83dd-4e1af078c156', 'dimostrare curiosità'),
  ('http://data.europa.eu/esco/skill/669b75d8-671c-4a1c-8e0b-6466c513c27d', 'dimostrare fiducia'),
  ('http://data.europa.eu/esco/skill/2058f70f-af29-460d-b319-9048c6db0d18', 'dimostrare imparzialità'),
  ('http://data.europa.eu/esco/skill/1fce1197-3a5b-45b7-8797-575cd3b57a01', 'dimostrare impegno'),
  ('http://data.europa.eu/esco/skill/9bf266a6-188b-4d17-a22f-2f266d76832b', 'dimostrare la volontà di apprendere'),
  ('http://data.europa.eu/esco/skill/72d1fa5d-1b7f-48e7-84e3-6e779841ddf1', 'dimostrare lealtà'),
  ('http://data.europa.eu/esco/skill/bdcf429c-5ccf-4c3d-bb61-4c987573a35e', 'dimostrare spirito imprenditoriale'),
  ('http://data.europa.eu/esco/skill/59ad10b1-6f71-4dd4-ad1f-a1fdf68bc2fb', 'esercitare la propria responsabilità professionale'),
  ('http://data.europa.eu/esco/skill/5a927fa0-462e-4d54-ae12-97fd6ca45762', 'esercitare l’autocontrollo'),
  ('http://data.europa.eu/esco/skill/67dbfc2a-3dd4-41a1-90bd-97035e7add60', 'essere aggiornati sui social media'),
  ('http://data.europa.eu/esco/skill/abbf6f61-04eb-4e1a-9694-05ba28ac38bf', 'essere riservati'),
  ('http://data.europa.eu/esco/skill/286e486c-a094-4715-8e5b-a2370b09a408', 'gestire azioni correttive'),
  ('http://data.europa.eu/esco/skill/d9013e0e-e937-43d5-ab71-0e917ee882b8', 'gestire il tempo'),
  ('http://data.europa.eu/esco/skill/1d1fedcb-4995-44ac-90f5-f31a157ce512', 'gestire la frustrazione'),
  ('http://data.europa.eu/esco/skill/35ebe444-9ece-4fbc-a55d-e99ea37267ae', 'gestire la qualità'),
  ('http://data.europa.eu/esco/skill/5cd1930c-278d-4929-b413-27352f5b3687', 'gestire le incertezze'),
  ('http://data.europa.eu/esco/skill/a8460be3-f4ba-44a0-a961-0389069a3614', 'gestire le situazioni di stress'),
  ('http://data.europa.eu/esco/skill/7a147904-22b3-498a-b4d9-7bceeb86b45d', 'gestire lo stress'),
  ('http://data.europa.eu/esco/skill/e5d1039d-f206-4031-abdd-cd4d222d9f87', 'gestire ordini multipli contemporaneamente'),
  ('http://data.europa.eu/esco/skill/60c78287-22eb-4103-9c8c-28deaa460da0', 'lavorare in gruppo'),
  ('http://data.europa.eu/esco/skill/156f8c5b-894a-4ccc-a70e-37a2726f3f00', 'lavorare in maniera ergonomica'),
  ('http://data.europa.eu/esco/skill/7a93e22f-54d8-4bf0-9213-d711f6601b49', 'lavorare in modo efficiente'),
  ('http://data.europa.eu/esco/skill/a812b11d-6e0a-4c5a-87ae-02bcc5ccfc9c', 'lavorare in modo indipendente nelle vendite'),
  ('http://data.europa.eu/esco/skill/c29aa9d2-4da8-4bdd-831c-8d4a2fb51730', 'lavorare indipendentemente'),
  ('http://data.europa.eu/esco/skill/9cfd2219-553c-4d67-81e5-951e87c65135', 'mantenere la concentrazione per lunghi periodi'),
  ('http://data.europa.eu/esco/skill/fa46a48d-9cb9-422d-afab-1047654dbcdd', 'memorizzare informazioni'),
  ('http://data.europa.eu/esco/skill/19a64e91-bfe3-4c48-9225-3bb1229b12f0', 'mostrare determinazione'),
  ('http://data.europa.eu/esco/skill/77b636e8-fab3-41a8-8022-1e0a354059dc', 'mostrare empatia'),
  ('http://data.europa.eu/esco/skill/001115fb-569f-4ee6-8381-c6807ef2527f', 'mostrare spirito di iniziativa'),
  ('http://data.europa.eu/esco/skill/e2d44a9b-f28c-489e-9861-b654b5ded507', 'motivare gli altri'),
  ('http://data.europa.eu/esco/skill/7954861c-86d4-4529-afbb-2c23dab9ac74', 'negoziare compromessi'),
  ('CUSTOM::heuresys_1087', 'negoziazione con i fornitori'),
  ('http://data.europa.eu/esco/skill/4707da90-9cfc-46ca-8de0-38a0b7bfb137', 'pensare in modo analitico'),
  ('http://data.europa.eu/esco/skill/c624c6a3-b0ba-4a31-a296-0d433fe47e41', 'pensare in modo creativo'),
  ('http://data.europa.eu/esco/skill/c2a0c52c-0b4b-4180-a918-92650ea3b458', 'pensare in modo innovativo'),
  ('http://data.europa.eu/esco/skill/d56e2c2f-3e01-4b76-a7bb-ecb6d430172f', 'pensare in modo olistico'),
  ('http://data.europa.eu/esco/skill/e186976a-64f0-4052-a25b-297d19e1d0ec', 'pensare in modo proattivo'),
  ('http://data.europa.eu/esco/skill/20012caa-b63c-4cb9-b2b8-01a1cfdfc1d1', 'pensare rapidamente'),
  ('http://data.europa.eu/esco/skill/d62d2b4c-a6f8-439e-8a1b-4f29ab5f2c47', 'prendere decisioni'),
  ('http://data.europa.eu/esco/skill/83e6510b-ffeb-4aec-959c-4265fd0ff7b7', 'prestare attenzione ai dettagli'),
  ('http://data.europa.eu/esco/skill/ebfe7b18-1fad-463f-9509-8ef1a5736045', 'prestare servizi in modo flessibile'),
  ('http://data.europa.eu/esco/skill/49e1eb78-e6b1-4116-8e9f-f23316ee503e', 'reagire con calma in situazioni di stress'),
  ('http://data.europa.eu/esco/skill/be7c80ee-0b7a-455c-8928-055cfa65076c', 'reagire rapidamente ad imprevisti'),
  ('http://data.europa.eu/esco/skill/113b4428-0a31-4199-8496-070af7854b91', 'rispettare gli impegni'),
  ('http://data.europa.eu/esco/skill/a1a8e4ae-f1e3-44aa-9067-e587e69634cd', 'rispettare le preferenze culturali'),
  ('http://data.europa.eu/esco/skill/4932c6e3-f6c7-49bf-bf66-f8508237054f', 'rispettare lo scadenzario'),
  ('http://data.europa.eu/esco/skill/96de2e86-e287-41f2-88ab-15a2343afc6f', 'risolvere i conflitti'),
  ('http://data.europa.eu/esco/skill/14832d87-2f2f-4895-b290-e4760ebae42a', 'risolvere i problemi tecnici'),
  ('http://data.europa.eu/esco/skill/adc6dc11-3376-467b-96c5-9b0a21edc869', 'risolvere problemi'),
  ('http://data.europa.eu/esco/skill/8330c86e-63cf-4be6-849f-4f77628cc5c5', 'soddisfare i clienti'),
  ('http://data.europa.eu/esco/skill/095b0a0f-9b66-4e42-965e-d1c538a2986f', 'stabilire gli indicatori chiave di prestazione (KPI) del processo di produzione'),
  ('http://data.europa.eu/esco/skill/2d780738-9b34-40a3-adbb-590001f6ff86', 'svolgere compiti tecnicamente impegnativi'),
  ('http://data.europa.eu/esco/skill/25e16679-a7d0-464d-916c-63210001bbab', 'tenere un comportamento affidabile');

-- CP 2021 non ha corrispondenze con ISCO nel database: si dichiarano i gruppi, e valgono con tutto ciò
-- che sta sotto e i gruppi che stanno sopra.
DROP TABLE IF EXISTS pg_temp._cp2021;
CREATE TEMP TABLE _cp2021 (ambito text NOT NULL, gruppo text NOT NULL);
INSERT INTO _cp2021 (ambito, gruppo) VALUES
  ('*', '1.2.3'), ('*', '2.1.1.3'), ('*', '2.2.1.4'), ('*', '2.5.1.2'), ('*', '2.5.1.3'), ('*', '2.5.1.4'),
  ('*', '2.5.1.5'), ('*', '2.5.1.6'), ('*', '2.5.2.1'), ('*', '2.5.2.2'), ('*', '2.5.4.3'), ('*', '2.7'),
  ('*', '3.1.2.1'), ('*', '3.1.2.2'), ('*', '3.1.2.3'), ('*', '3.1.2.4'), ('*', '3.1.2.5'), ('*', '3.3.1'),
  ('*', '3.3.3.1'), ('*', '3.3.3.4'), ('*', '3.3.3.5'), ('*', '3.3.3.6'), ('*', '3.4.1.2'), ('*', '4.1'),
  ('*', '4.2.2.1'), ('*', '4.2.2.3'), ('*', '4.2.2.4'), ('*', '4.3.1.1'), ('*', '4.3.2'), ('*', '4.4.1.1'),
  ('*', '4.4.1.3'), ('*', '4.4.2.1'),
  ('FIN_BANKING', '1.2.1.7'), ('FIN_BANKING', '1.2.2.7'), ('FIN_BANKING', '1.3.1.7'), ('FIN_BANKING', '2.5.3.1'),
  ('FIN_BANKING', '3.3.2'), ('FIN_BANKING', '4.2.1.1'), ('FIN_BANKING', '4.2.1.3'),
  ('MGMT_CONSULTING', '1.2.1.8'), ('MGMT_CONSULTING', '1.2.2.8'), ('MGMT_CONSULTING', '1.3.1.8'), ('MGMT_CONSULTING', '2.5.3.1');

-- ─── 2. il perimetro di ogni versione ────────────────────────────────────────────────────────────────
DROP TABLE IF EXISTS pg_temp._versioni;
CREATE TEMP TABLE _versioni AS
SELECT vv.blueprint_variant_version_id AS versione, f.blueprint_family_id AS famiglia_id, f.blueprint_family_code AS famiglia
  FROM sys.sys_blueprint_variant_versions vv
  JOIN sys.sys_blueprint_variants v ON v.blueprint_variant_id = vv.blueprint_variant_version_variant_id
  JOIN sys.sys_blueprint_families f ON f.blueprint_family_id = v.blueprint_variant_family_id
 WHERE vv.blueprint_variant_version_status = 'PUBLISHED'
   AND f.blueprint_family_code IN (SELECT ambito FROM _professioni)
   AND NOT EXISTS (SELECT 1 FROM sys.sys_blueprint_content_perimeters p
                    WHERE p.blueprint_content_perimeter_version_id = vv.blueprint_variant_version_id
                      AND p.origine_dato <> 'COMPOSTO');

DROP TABLE IF EXISTS pg_temp._voci;
CREATE TEMP TABLE _voci (versione uuid NOT NULL, schema_voce varchar(24) NOT NULL, codice text NOT NULL, uri text,
                         PRIMARY KEY (versione, schema_voce, codice));

-- le professioni che il database conosce
INSERT INTO _voci (versione, schema_voce, codice, uri)
SELECT DISTINCT v.versione, 'ESCO_OCCUPAZIONE', p.uri, p.uri
  FROM _versioni v
  JOIN _professioni p ON p.ambito IN ('*', v.famiglia)
  JOIN sys.sys_esco_occupation_embeddings oe ON oe.esco_uri = p.uri;

-- le competenze di quelle professioni
INSERT INTO _voci (versione, schema_voce, codice, uri)
SELECT x.versione, 'ESCO_COMPETENZA', s.skill_esco_uri, s.skill_esco_uri
  FROM (SELECT o.versione, r.occupation_skill_req_skill_id AS skill_id
          FROM _voci o
          JOIN sys.sys_occupation_skill_requirements r ON r.occupation_skill_req_occupation_uri = o.codice
         WHERE o.schema_voce = 'ESCO_OCCUPAZIONE'
         GROUP BY 1, 2
        HAVING bool_or(r.occupation_skill_req_relation = 'ESSENTIAL')
            OR count(DISTINCT o.codice) >= 2) x
  JOIN sys.sys_skills s ON s.skill_id = x.skill_id
 WHERE s.skill_tenant_id IS NULL AND s.skill_esco_uri IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM _altri_settori e WHERE e.uri = s.skill_esco_uri)
ON CONFLICT DO NOTHING;

-- lingue (gruppo L), competenze trasversali e competenze della piattaforma (CUSTOM::). Solo dove le
-- corrispondenze ESCO ci sono: senza, il perimetro delle competenze resterebbe di poche voci e nasconderebbe
-- tutto il resto, mentre deve restare transitorio.
INSERT INTO _voci (versione, schema_voce, codice, uri)
SELECT v.versione, 'ESCO_COMPETENZA', s.skill_esco_uri, s.skill_esco_uri
  FROM (SELECT DISTINCT versione FROM _voci WHERE schema_voce = 'ESCO_COMPETENZA') v
 CROSS JOIN sys.sys_skills s
 WHERE s.skill_tenant_id IS NULL AND s.skill_esco_uri IS NOT NULL
   AND (s.skill_esco_uri LIKE 'CUSTOM::%' OR s.skill_metadata ->> 'skill_group_uri' ~ '/skill/L[0-9.]*$'
        OR s.skill_esco_uri IN (SELECT uri FROM _trasversali))
   AND NOT EXISTS (SELECT 1 FROM _altri_settori e WHERE e.uri = s.skill_esco_uri)
ON CONFLICT DO NOTHING;

-- ISCO-08: i gruppi delle professioni scelte, con quelli che stanno sopra
INSERT INTO _voci (versione, schema_voce, codice)
SELECT DISTINCT o.versione, 'ISCO_08', oc.occupation_classification_code
  FROM _voci o
  JOIN sys.sys_esco_occupation_embeddings oe ON oe.esco_uri = o.codice
 CROSS JOIN generate_series(1, 4) n
  JOIN sys.sys_occupation_classifications oc
    ON oc.occupation_classification_scheme = 'ISCO_08'
   AND oc.occupation_classification_code = left(split_part(oe.isco_code, '.', 1), n)
 WHERE o.schema_voce = 'ESCO_OCCUPAZIONE'
ON CONFLICT DO NOTHING;

-- CP 2021: il gruppo, ciò che contiene e ciò che lo contiene
INSERT INTO _voci (versione, schema_voce, codice)
SELECT DISTINCT v.versione, 'CP2021', oc.occupation_classification_code
  FROM _versioni v
  JOIN _cp2021 g ON g.ambito IN ('*', v.famiglia)
  JOIN sys.sys_occupation_classifications oc
    ON oc.occupation_classification_scheme = 'CP_2021'
   AND (oc.occupation_classification_code = g.gruppo
        OR oc.occupation_classification_code LIKE g.gruppo || '.%'
        OR g.gruppo LIKE oc.occupation_classification_code || '.%')
ON CONFLICT DO NOTHING;

-- ATECO e NACE: le classi dichiarate per la famiglia, con tutto ciò che contengono e ciò che le contiene
INSERT INTO _voci (versione, schema_voce, codice)
WITH RECURSIVE radici AS (
  SELECT DISTINCT v.versione, d.activity_classification_scheme AS sch, c.activity_classification_code AS cod
    FROM _versioni v
    JOIN sys.sys_blueprint_family_activity_classes fc ON fc.blueprint_family_activity_class_family_id = v.famiglia_id
    JOIN sys.sys_activity_classifications c ON c.activity_classification_id = fc.blueprint_family_activity_class_classification_id
    -- la divisione ha lo stesso codice in ATECO 2025 e in NACE 2.1
    JOIN sys.sys_activity_classifications d ON d.activity_classification_code = c.activity_classification_code
   WHERE d.activity_classification_scheme IN ('ATECO_2025', 'NACE_REV_2_1')
), giu AS (
  SELECT versione, sch, cod FROM radici
  UNION
  SELECT g.versione, g.sch, a.activity_classification_code
    FROM giu g JOIN sys.sys_activity_classifications a
      ON a.activity_classification_scheme = g.sch AND a.activity_classification_parent_code = g.cod
), su AS (
  SELECT versione, sch, cod FROM radici
  UNION
  SELECT s.versione, s.sch, a.activity_classification_parent_code
    FROM su s JOIN sys.sys_activity_classifications a
      ON a.activity_classification_scheme = s.sch AND a.activity_classification_code = s.cod
   WHERE a.activity_classification_parent_code IS NOT NULL
)
SELECT DISTINCT versione, CASE sch WHEN 'NACE_REV_2_1' THEN 'NACE_2_1' ELSE sch END, cod
  FROM (SELECT * FROM giu UNION SELECT * FROM su) t
ON CONFLICT DO NOTHING;

-- lo stato dichiarato: ciò che la composizione non dà più si toglie, ciò che manca si aggiunge
DELETE FROM sys.sys_blueprint_content_perimeters p
 USING _versioni v
 WHERE p.blueprint_content_perimeter_version_id = v.versione
   AND p.origine_dato = 'COMPOSTO'
   AND NOT EXISTS (SELECT 1 FROM _voci x
                    WHERE x.versione = v.versione AND x.schema_voce = p.blueprint_content_perimeter_scheme
                      AND x.codice = p.blueprint_content_perimeter_code);

INSERT INTO sys.sys_blueprint_content_perimeters
  (blueprint_content_perimeter_version_id, blueprint_content_perimeter_scheme, blueprint_content_perimeter_code,
   blueprint_content_perimeter_uri, origine_dato)
SELECT versione, schema_voce, codice, uri, 'COMPOSTO' FROM _voci
ON CONFLICT ON CONSTRAINT sys_blueprint_content_perimeters_uq DO NOTHING;

-- ─── 3. il settore degli indicatori, dei corsi e delle famiglie di competenze comuni ─────────────────
-- Qui il verso è l'opposto: una voce è di tutti finché non dichiara il suo settore. Chi amministra la
-- piattaforma la può cambiare dai metadati: la migrazione scrive solo dove la chiave manca.
UPDATE sys.sys_kpi_definitions
   SET kpi_definition_metadata = kpi_definition_metadata || '{"settori": ["MANUFACTURING"]}'::jsonb
 WHERE kpi_definition_tenant_id IS NULL AND kpi_definition_code IN ('OEE', 'DEFECT-RATE', 'UPTIME')
   AND NOT kpi_definition_metadata ? 'settori';
UPDATE sys.sys_learning_modules
   SET learning_module_metadata = learning_module_metadata || '{"settori": ["MANUFACTURING"]}'::jsonb
 WHERE learning_module_tenant_id IS NULL AND learning_module_code IN ('LEAD-PROD-001', 'PROD-SUP-001', 'SENS-001')
   AND NOT learning_module_metadata ? 'settori';
UPDATE sys.sys_skill_families
   SET skill_family_metadata = skill_family_metadata || '{"settori": ["MANUFACTURING", "CONSTRUCTION"]}'::jsonb
 WHERE skill_family_code IN (
       'OLDDB::esco_skill_groups::925d2120-1457-4ada-b363-f1738a397ee4',  -- Costruzione
       'OLDDB::esco_skill_groups::228c32f7-5a65-459a-8408-8ff9ea934ef1',  -- Lavorare con macchinari e attrezzature specializzate
       'OLDDB::esco_skill_groups::3b44d362-3990-4f69-b25c-336e5b8b7257')  -- Movimentazione e spostamento
   AND NOT skill_family_metadata ? 'settori';

-- ─── 4. le funzioni: una per catalogo ────────────────────────────────────────────────────────────────
-- La versione in vigore è la stessa di apps/api/src/lib/scope/profilo.ts (VERSIONE_IN_VIGORE_SQL).
CREATE OR REPLACE FUNCTION sys.fn_perimetro_versioni(p_tenant uuid)
RETURNS TABLE (versione uuid, famiglia varchar) LANGUAGE sql STABLE AS $f$
  SELECT vv.blueprint_variant_version_id, f.blueprint_family_code
    FROM sys.sys_blueprint_activations a
    JOIN sys.sys_blueprint_variant_versions vv
      ON vv.blueprint_variant_version_variant_id = a.blueprint_activation_variant_id
     AND (vv.blueprint_variant_version_id = a.blueprint_activation_variant_version_id
          OR (a.blueprint_activation_variant_version_id IS NULL AND vv.blueprint_variant_version_status = 'PUBLISHED'))
    JOIN sys.sys_blueprint_variants v ON v.blueprint_variant_id = a.blueprint_activation_variant_id
    JOIN sys.sys_blueprint_families f ON f.blueprint_family_id = v.blueprint_variant_family_id
   WHERE a.blueprint_activation_tenant_id = p_tenant
     AND a.blueprint_activation_status = 'ACTIVE'
     AND a.blueprint_activation_effective_from <= (now() AT TIME ZONE 'Europe/Rome')::date
     AND (a.blueprint_activation_effective_to IS NULL
          OR a.blueprint_activation_effective_to >= (now() AT TIME ZONE 'Europe/Rome')::date)
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_versioni(uuid) IS
  'Le versioni del modello in vigore per un tenant e la loro famiglia, cioè il tipo di azienda (ADR-0046).';

CREATE OR REPLACE FUNCTION sys.fn_perimetro_voci(p_tenant uuid, p_scheme text)
RETURNS TABLE (codice text) LANGUAGE sql STABLE AS $f$
  SELECT DISTINCT p.blueprint_content_perimeter_code
    FROM sys.fn_perimetro_versioni(p_tenant) v
    JOIN sys.sys_blueprint_content_perimeters p ON p.blueprint_content_perimeter_version_id = v.versione
   WHERE p.blueprint_content_perimeter_scheme = p_scheme
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_voci(uuid, text) IS
  'I codici del perimetro di un tenant per uno schema. Nessuna riga = stato transitorio: il catalogo resta intero (ADR-0046 §2).';

CREATE OR REPLACE FUNCTION sys.fn_perimetro_competenze(p_tenant uuid)
RETURNS TABLE (skill_id uuid) LANGUAGE sql STABLE AS $f$
  WITH voci AS MATERIALIZED (SELECT codice FROM sys.fn_perimetro_voci(p_tenant, 'ESCO_COMPETENZA')),
  usate AS MATERIALIZED (
    SELECT user_skill_skill_id AS id FROM sys.sys_user_skills WHERE user_skill_tenant_id = p_tenant
    UNION SELECT user_skill_evidence_skill_id FROM sys.sys_user_skill_evidence WHERE user_skill_evidence_tenant_id = p_tenant
    UNION SELECT r.skill_id FROM sys.sys_position_skill_requirements r WHERE r.position_skill_requirement_tenant_id = p_tenant
    UNION SELECT position_skill_requirement_history_skill_id FROM sys.sys_position_skill_requirement_history
           WHERE position_skill_requirement_history_tenant_id = p_tenant
    UNION SELECT learning_gap_skill_id FROM sys.sys_learning_gaps WHERE learning_gap_tenant_id = p_tenant
    UNION SELECT m.skill_learning_mapping_skill_id FROM sys.sys_skill_learning_mappings m
            JOIN sys.sys_learning_modules lm ON lm.learning_module_id = m.skill_learning_mapping_module_id
           WHERE lm.learning_module_tenant_id = p_tenant)
  SELECT s.skill_id
    FROM sys.sys_skills s
   WHERE s.skill_tenant_id = p_tenant
      OR (s.skill_is_global
          AND (NOT EXISTS (SELECT 1 FROM voci)
               OR s.skill_esco_uri IN (SELECT codice FROM voci)
               -- una competenza comune che la piattaforma ha scritto da sé non sta in ESCO e nessuna professione
               -- la chiede: è di tutti, altrimenti una voce nuova non la vedrebbe nessuna azienda
               OR s.skill_esco_uri IS NULL OR s.skill_esco_uri LIKE 'CUSTOM::%'
               OR s.skill_id IN (SELECT id FROM usate)))
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_competenze(uuid) IS
  'Le competenze che un tenant vede: il perimetro del suo tipo di azienda, quelle che usa già, quelle proprie (ADR-0046).';

CREATE OR REPLACE FUNCTION sys.fn_perimetro_professioni_esco(p_tenant uuid)
RETURNS TABLE (esco_uri text) LANGUAGE sql STABLE AS $f$
  WITH voci AS MATERIALIZED (SELECT codice FROM sys.fn_perimetro_voci(p_tenant, 'ESCO_OCCUPAZIONE'))
  SELECT oe.esco_uri::text
    FROM sys.sys_esco_occupation_embeddings oe
   WHERE NOT EXISTS (SELECT 1 FROM voci) OR oe.esco_uri IN (SELECT codice FROM voci)
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_professioni_esco(uuid) IS
  'Le professioni ESCO che un tenant vede nelle proposte e nelle ricerche (ADR-0046).';

CREATE OR REPLACE FUNCTION sys.fn_perimetro_classi_professione(p_tenant uuid)
RETURNS TABLE (occupation_classification_id uuid) LANGUAGE sql STABLE AS $f$
  WITH voci AS MATERIALIZED (
    SELECT 'ISCO_08'::text AS sch, codice FROM sys.fn_perimetro_voci(p_tenant, 'ISCO_08')
    UNION ALL SELECT 'CP_2021', codice FROM sys.fn_perimetro_voci(p_tenant, 'CP2021'))
  SELECT c.occupation_classification_id
    FROM sys.sys_occupation_classifications c
   WHERE NOT EXISTS (SELECT 1 FROM voci v WHERE v.sch = c.occupation_classification_scheme)
      OR (c.occupation_classification_scheme, c.occupation_classification_code) IN (SELECT sch, codice FROM voci)
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_classi_professione(uuid) IS
  'Le voci ISCO-08 e CP 2021 che un tenant vede (ADR-0046).';

CREATE OR REPLACE FUNCTION sys.fn_perimetro_classi_attivita(p_tenant uuid)
RETURNS TABLE (activity_classification_id uuid) LANGUAGE sql STABLE AS $f$
  WITH voci AS MATERIALIZED (
    SELECT 'ATECO_2025'::text AS sch, codice FROM sys.fn_perimetro_voci(p_tenant, 'ATECO_2025')
    UNION ALL SELECT 'NACE_REV_2_1', codice FROM sys.fn_perimetro_voci(p_tenant, 'NACE_2_1'))
  SELECT c.activity_classification_id
    FROM sys.sys_activity_classifications c
   WHERE NOT EXISTS (SELECT 1 FROM voci v WHERE v.sch = c.activity_classification_scheme)
      OR (c.activity_classification_scheme, c.activity_classification_code) IN (SELECT sch, codice FROM voci)
      OR c.activity_classification_id IN (SELECT t.enterprise_typing_industry_class_id FROM sys.sys_enterprise_typing_profiles t
                                           WHERE t.enterprise_typing_tenant_id = p_tenant)
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_classi_attivita(uuid) IS
  'Le voci ATECO e NACE che un tenant vede, compresa quella che ha già dichiarato per sé (ADR-0046).';

CREATE OR REPLACE FUNCTION sys.fn_perimetro_indicatori(p_tenant uuid)
RETURNS TABLE (kpi_definition_id uuid) LANGUAGE sql STABLE AS $f$
  WITH famiglie AS MATERIALIZED (SELECT coalesce(array_agg(DISTINCT famiglia::text), '{}') AS f FROM sys.fn_perimetro_versioni(p_tenant)),
  usati AS MATERIALIZED (
    SELECT kpi_target_kpi_id AS id FROM sys.sys_kpi_targets WHERE kpi_target_tenant_id = p_tenant
    UNION SELECT kpi_measurement_kpi_id FROM sys.sys_kpi_measurements WHERE kpi_measurement_tenant_id = p_tenant
    UNION SELECT r.kpi_definition_id FROM sys.sys_position_kpi_requirements r WHERE r.position_kpi_requirement_tenant_id = p_tenant
    UNION SELECT user_kpi_evidence_kpi_id FROM sys.sys_user_kpi_evidence WHERE user_kpi_evidence_tenant_id = p_tenant
    UNION SELECT kpi_assessment_result_kpi_id FROM sys.sys_kpi_assessment_results WHERE kpi_assessment_result_tenant_id = p_tenant
    UNION SELECT organization_unit_kpi_template_kpi_id FROM sys.sys_organization_unit_kpi_templates
           WHERE organization_unit_kpi_template_tenant_id = p_tenant)
  SELECT k.kpi_definition_id
    FROM sys.sys_kpi_definitions k, famiglie
   WHERE k.kpi_definition_tenant_id = p_tenant
      OR (k.kpi_definition_is_global
          AND (NOT k.kpi_definition_metadata ? 'settori' OR f = '{}' OR k.kpi_definition_metadata -> 'settori' ?| f
               OR k.kpi_definition_id IN (SELECT id FROM usati)))
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_indicatori(uuid) IS
  'Gli indicatori che un tenant vede: i comuni senza settore o del suo settore, quelli che usa già, quelli propri (ADR-0046).';

CREATE OR REPLACE FUNCTION sys.fn_perimetro_corsi(p_tenant uuid)
RETURNS TABLE (learning_module_id uuid) LANGUAGE sql STABLE AS $f$
  WITH famiglie AS MATERIALIZED (SELECT coalesce(array_agg(DISTINCT famiglia::text), '{}') AS f FROM sys.fn_perimetro_versioni(p_tenant)),
  usati AS MATERIALIZED (
    SELECT training_initiative_module_id AS id FROM sys.sys_training_initiatives WHERE training_initiative_tenant_id = p_tenant
    UNION SELECT user_learning_assignment_module_id FROM sys.sys_user_learning_assignments WHERE user_learning_assignment_tenant_id = p_tenant
    UNION SELECT user_learning_evidence_module_id FROM sys.sys_user_learning_evidence WHERE user_learning_evidence_tenant_id = p_tenant
    UNION SELECT s.learning_path_step_module_id FROM sys.sys_learning_path_steps s
            JOIN sys.sys_learning_paths lp ON lp.learning_path_id = s.learning_path_step_path_id
           WHERE lp.learning_path_tenant_id = p_tenant)
  SELECT m.learning_module_id
    FROM sys.sys_learning_modules m, famiglie
   WHERE m.learning_module_tenant_id = p_tenant
      OR (m.learning_module_is_global
          AND (NOT m.learning_module_metadata ? 'settori' OR f = '{}' OR m.learning_module_metadata -> 'settori' ?| f
               OR m.learning_module_id IN (SELECT id FROM usati)))
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_corsi(uuid) IS
  'I corsi che un tenant vede: i comuni senza settore o del suo settore, quelli che usa già, quelli propri (ADR-0046).';

CREATE OR REPLACE FUNCTION sys.fn_perimetro_famiglie_competenze(p_tenant uuid)
RETURNS TABLE (skill_family_id uuid) LANGUAGE sql STABLE AS $f$
  WITH famiglie AS MATERIALIZED (SELECT coalesce(array_agg(DISTINCT famiglia::text), '{}') AS f FROM sys.fn_perimetro_versioni(p_tenant))
  SELECT s.skill_family_id
    FROM sys.sys_skill_families s, famiglie
   WHERE NOT s.skill_family_metadata ? 'settori' OR f = '{}' OR s.skill_family_metadata -> 'settori' ?| f
      OR EXISTS (SELECT 1 FROM sys.sys_skill_categories c JOIN sys.sys_skills k ON k.skill_category_id = c.skill_category_id
                  WHERE c.skill_category_family_id = s.skill_family_id
                    AND k.skill_id IN (SELECT p.skill_id FROM sys.fn_perimetro_competenze(p_tenant) p))
$f$;
COMMENT ON FUNCTION sys.fn_perimetro_famiglie_competenze(uuid) IS
  'Le famiglie di competenze che un tenant vede: quelle senza settore o del suo settore, e quelle che contengono una competenza visibile (ADR-0046).';

-- ─── 5. post-condizioni ──────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  r record;
  quante integer;
  perse integer;
BEGIN
  FOR r IN SELECT v.versione, v.famiglia FROM _versioni v LOOP
    SELECT count(*) INTO quante FROM sys.sys_blueprint_content_perimeters
     WHERE blueprint_content_perimeter_version_id = r.versione AND blueprint_content_perimeter_scheme = 'ESCO_COMPETENZA';
    IF quante > 0 AND (quante < 500 OR quante > 5000) THEN
      RAISE EXCEPTION '000568: il perimetro di % ha % competenze, fuori da 500-5000', r.famiglia, quante;
    END IF;
    RAISE NOTICE '000568: % — % competenze nel perimetro', r.famiglia, quante;
  END LOOP;

  FOR r IN SELECT tenant_id, tenant_code FROM sys.sys_tenancies LOOP
    -- nessuna voce usata da persone e posizioni può restare fuori: la regola la tiene dentro, qui si misura
    SELECT count(*) INTO perse
      FROM (SELECT user_skill_skill_id AS id FROM sys.sys_user_skills WHERE user_skill_tenant_id = r.tenant_id
            UNION SELECT skill_id FROM sys.sys_position_skill_requirements WHERE position_skill_requirement_tenant_id = r.tenant_id) u
     WHERE u.id NOT IN (SELECT skill_id FROM sys.fn_perimetro_competenze(r.tenant_id));
    IF perse > 0 THEN
      RAISE EXCEPTION '000568: % competenze usate da % restano fuori dal suo perimetro', perse, r.tenant_code;
    END IF;
  END LOOP;
END $$;

DROP TABLE IF EXISTS pg_temp._voci;
DROP TABLE IF EXISTS pg_temp._versioni;
DROP TABLE IF EXISTS pg_temp._cp2021;
DROP TABLE IF EXISTS pg_temp._trasversali;
DROP TABLE IF EXISTS pg_temp._altri_settori;
DROP TABLE IF EXISTS pg_temp._professioni;
