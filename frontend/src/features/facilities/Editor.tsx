import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { categories, features, facilityInput } from "@accessplus/shared";
import { Action, Feedback } from "../../components/Controls";
import { useFacility } from "./queries";
import { facilityApi } from "../../services/api/facilityApi";
export default function Editor() {
  const { id } = useParams();
  const { data, error } = useFacility(id ?? "");
  const cache = useQueryClient();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: (form: FormData) => {
      const input = facilityInput.safeParse({
        name: form.get("name"),
        address: form.get("address"),
        category: form.get("category"),
        features: form.getAll("features"),
        location: {
          type: "Point",
          coordinates: [
            Number(form.get("longitude")),
            Number(form.get("latitude")),
          ],
        },
      });
      if (!input.success) throw new Error(input.error.issues[0]?.message);
      return facilityApi.save({ id, input: input.data });
    },
    onSuccess: async (place) => {
      void cache.invalidateQueries({ queryKey: ["private", "admin"] });
      await cache.invalidateQueries({ queryKey: ["facilities"] });
      navigate("/facilities/" + place.id, { replace: true });
    },
  });
  if (id && !data)
    return (
      <Feedback error={!!error}>
        {error?.message ?? "Loading facility…"}
      </Feedback>
    );
  return (
    <section className="wrap article editor">
      <h1>{id ? "Edit place" : "Add place"}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(new FormData(e.currentTarget));
        }}
      >
        <label>
          Name
          <input
            name="name"
            required
            minLength={2}
            maxLength={120}
            defaultValue={data?.name}
          />
        </label>
        <label>
          Address
          <input
            name="address"
            required
            minLength={3}
            maxLength={250}
            defaultValue={data?.address}
          />
        </label>
        <label>
          Category
          <select name="category" defaultValue={data?.category}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Latitude
          <input
            name="latitude"
            type="number"
            required
            min={-90}
            max={90}
            step="any"
            defaultValue={data?.location.coordinates[1]}
          />
        </label>
        <label>
          Longitude
          <input
            name="longitude"
            type="number"
            required
            min={-180}
            max={180}
            step="any"
            defaultValue={data?.location.coordinates[0]}
          />
        </label>
        <fieldset>
          <legend>Listed features</legend>
          {features.map((f) => (
            <label key={f}>
              <input
                name="features"
                value={f}
                type="checkbox"
                defaultChecked={data?.features.includes(f)}
              />
              {f}
            </label>
          ))}
        </fieldset>
        {save.error && <Feedback error>{save.error.message}</Feedback>}
        <div className="section-head">
          <Action type="submit" className="primary" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save place"}
          </Action>
          <Link to={id ? "/facilities/" + id : "/explore"}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}
