CREATE TABLE IF NOT EXISTS public.receipt_adjustments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  hotel_code text NOT NULL,
  order_no text NOT NULL,
  department text NOT NULL,
  recipient_name text NOT NULL,
  action text NOT NULL CHECK (action IN ('quantity_changed','item_added')),
  item_id bigint,
  item_name_ar text NOT NULL,
  item_name_en text NOT NULL DEFAULT '',
  previous_quantity numeric,
  new_quantity numeric NOT NULL CHECK (new_quantity >= 0),
  unit text NOT NULL DEFAULT 'قطعة',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS receipt_adjustments_hotel_time_idx
  ON public.receipt_adjustments(hotel_code, created_at DESC);
CREATE INDEX IF NOT EXISTS receipt_adjustments_order_idx
  ON public.receipt_adjustments(order_id, created_at);
ALTER TABLE public.receipt_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.receipt_adjustments FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.receipt_adjustments TO service_role;

CREATE OR REPLACE FUNCTION public.hotel_receipt_confirm_with_changes(
  p_token_hash text, p_name text, p_items jsonb, p_signature text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $function$
DECLARE
  base_items jsonb;
  extras jsonb;
  result jsonb;
  ord record;
  row_data jsonb;
  item_id bigint;
  issued_qty numeric;
  received_qty numeric;
  nm_ar text;
  nm_en text;
  unit_name text;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
     OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 500
  THEN RAISE EXCEPTION 'invalid receipt payload'; END IF;

  SELECT id, hotel, no, dept INTO ord
  FROM public.orders
  WHERE kind='final' AND receipt_token_hash=p_token_hash
  LIMIT 1 FOR UPDATE;
  IF ord.id IS NULL THEN RAISE EXCEPTION 'receipt link not found'; END IF;

  SELECT coalesce(jsonb_agg(x), '[]'::jsonb) INTO base_items
  FROM jsonb_array_elements(p_items) x
  WHERE coalesce((x->>'is_added')::boolean,false)=false;
  SELECT coalesce(jsonb_agg(x), '[]'::jsonb) INTO extras
  FROM jsonb_array_elements(p_items) x
  WHERE coalesce((x->>'is_added')::boolean,false)=true;

  IF jsonb_array_length(base_items) < 1 THEN
    RAISE EXCEPTION 'original receipt items are required';
  END IF;

  result := public.hotel_receipt_confirm(p_token_hash,p_name,base_items,p_signature);
  IF coalesce((result->>'already_received')::boolean,false) THEN
    RETURN result;
  END IF;

  FOR row_data IN SELECT value FROM jsonb_array_elements(extras) LOOP
    nm_ar := btrim(coalesce(row_data->>'name_ar',''));
    nm_en := btrim(coalesce(row_data->>'name_en',''));
    unit_name := btrim(coalesce(row_data->>'unit','قطعة'));
    received_qty := nullif(row_data->>'received','')::numeric;
    IF length(nm_ar)<1 OR length(nm_ar)>120 OR length(nm_en)>120
       OR received_qty IS NULL OR received_qty<=0 OR received_qty>999999999
       OR length(unit_name)<1 OR length(unit_name)>24
    THEN RAISE EXCEPTION 'invalid added receipt item'; END IF;

    UPDATE public.receipt_confirmations
      SET items = items || jsonb_build_array(jsonb_build_object(
        'id',null,'name_ar',nm_ar,'name_en',nm_en,'requested',0,'issued',0,
        'received',received_qty,'unit',unit_name,'is_added',true
      ))
      WHERE order_id=ord.id;

    INSERT INTO public.receipt_adjustments(
      order_id,hotel_code,order_no,department,recipient_name,action,
      item_name_ar,item_name_en,previous_quantity,new_quantity,unit
    ) VALUES (
      ord.id,ord.hotel,ord.no,ord.dept,btrim(p_name),'item_added',
      nm_ar,nm_en,0,received_qty,unit_name
    );
  END LOOP;

  FOR row_data IN SELECT value FROM jsonb_array_elements(base_items) LOOP
    item_id := (row_data->>'id')::bigint;
    SELECT issued INTO issued_qty
    FROM jsonb_array_elements((result->'items')) x
    WHERE (x->>'id')::bigint=item_id LIMIT 1;
    received_qty := (row_data->>'received')::numeric;
    IF issued_qty IS NOT NULL AND received_qty IS DISTINCT FROM issued_qty THEN
      SELECT coalesce(i.ar,'صنف '||item_id::text),coalesce(i.en,'')
        INTO nm_ar,nm_en FROM public.items i WHERE i.id=item_id;
      INSERT INTO public.receipt_adjustments(
        order_id,hotel_code,order_no,department,recipient_name,action,item_id,
        item_name_ar,item_name_en,previous_quantity,new_quantity,unit
      ) VALUES (
        ord.id,ord.hotel,ord.no,btrim(p_name),'quantity_changed',item_id,
        coalesce(nm_ar,'صنف '||item_id::text),coalesce(nm_en,''),
        issued_qty,received_qty,coalesce((SELECT x->>'unit' FROM jsonb_array_elements(result->'items') x WHERE (x->>'id')::bigint=item_id LIMIT 1),'قطعة')
      );
    END IF;
  END LOOP;

  SELECT * INTO row_data FROM public.receipt_confirmations WHERE order_id=ord.id;
  result := result || jsonb_build_object('items',row_data.items);
  RETURN result;
END
$function$;

REVOKE ALL ON FUNCTION public.hotel_receipt_confirm_with_changes(text,text,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hotel_receipt_confirm_with_changes(text,text,jsonb,text) TO service_role;
