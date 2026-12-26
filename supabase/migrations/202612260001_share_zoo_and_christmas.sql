-- Zoo and Christmas drawings can be shared alongside Aquarium drawings.
begin;
alter table public.ocean_fish
 drop constraint ocean_fish_type_check,
 add constraint ocean_fish_type_check check (type in (
  'tropical','puffer','dolphin','jellyfish',
  'elephant','rhino','lion','zebra','pangolin','butterfly','eagle','buffalo',
  'santa','reindeer','snowman','elf','penguin','polarbear','gingerbread','snowyowl'
 )),
 -- Which sheet and model revision the artwork belongs to.
 add column model_version integer,
 -- False for drawings made on screen, which have no printed lines to clean up.
 add column template_lines boolean;
commit;
