import type { RequestHandler } from "express";
import type { Connection } from "mongoose";
import {
  facilityResponse,
  placesResponse,
  areasResponse,
} from "@accessplus/shared";
import { facilities } from "../services/facilities.ts";
import { geocoder } from "../services/geocoding.ts";
import type { Env } from "../config/env.ts";
export function facilityController(db: Connection, env: Env) {
  const service = facilities(db, env.NODE_ENV === "production");
  const lookup = geocoder(
    env.NOMINATIM_URL ?? "https://nominatim.openstreetmap.org/search",
    env.CLIENT_URL,
  );
  const list: RequestHandler = async (_, res) => {
    const result = await service.list(res.locals.query);
    res.json(
      placesResponse.parse({
        success: true,
        message: "Facilities found",
        ...result,
      }),
    );
  };
  const get: RequestHandler = async (_, res) => {
    res.json(
      facilityResponse.parse({
        success: true,
        message: "Facility details",
        data: await service.detail(res.locals.id),
        meta: {},
      }),
    );
  };
  const save: RequestHandler = async (req, res) => {
    const data = await service.save(
      req.body,
      res.locals.account,
      res.locals.id,
    );
    res.status(res.locals.id ? 200 : 201).json(
      facilityResponse.parse({
        success: true,
        message: "Facility saved",
        data,
        meta: {},
      }),
    );
  };
  const areas: RequestHandler = async (_, res) => {
    res.json(
      areasResponse.parse({
        success: true,
        message: "Area matches",
        data: await lookup(res.locals.query.q),
        meta: {},
      }),
    );
  };
  return { list, get, save, areas };
}
