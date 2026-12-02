BEGIN;
CREATE OR REPLACE FUNCTION public.xcmg_aso_bloquear_feriado() RETURNS trigger LANGUAGE plpgsql SET search_path TO public, pg_temp AS $$
DECLARE d date := NEW.data_prevista; y int; a int; b int; c int; h int; l int; m int; v int; pascoa date;
BEGIN
 IF d IS NULL THEN RETURN NEW; END IF;
 y:=extract(year from d)::int; a:=y%19; b:=y/100; c:=y%100;
 h:=(19*a+b-b/4-(b-(b+8)/25+1)/3+15)%30;
 l:=(32+2*(b%4)+2*(c/4)-h-c%4)%7; m:=(a+11*h+22*l)/451; v:=h+l-7*m+114;
 pascoa:=make_date(y,v/31,v%31+1);
 IF extract(dow from d)=0 OR to_char(d,'MM-DD') IN ('01-01','04-21','05-01','07-25','08-15','09-07','10-05','10-12','11-02','11-15','11-20','08-28','12-08','12-25') OR d IN (pascoa-2,pascoa+60) THEN RAISE EXCEPTION 'Data de exame bloqueada: domingo ou feriado'; END IF;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS xcmg_aso_bloquear_feriado ON public.xcmg_aso;
CREATE TRIGGER xcmg_aso_bloquear_feriado BEFORE INSERT OR UPDATE ON public.xcmg_aso FOR EACH ROW EXECUTE FUNCTION public.xcmg_aso_bloquear_feriado();
COMMIT;
