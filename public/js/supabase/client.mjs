// Inject a Supabase JS v2 client configured with the project URL and publishable key.
export function atlasAPI(client) {
  async function value(request) {
    const {data,error} = await request;
    if (error) throw error;
    return data;
  }
  const rpc = (name,args={}) => value(client.rpc("atlas_" + name,args));
  async function login(email,password) {
    await value(client.auth.signInWithPassword({email,password}));
    try {
      const role = await rpc("role");
      if (!["admin","supervisor"].includes(role)) throw new Error("Akun staf belum aktif.");
      return role;
    } catch (err) {
      await client.auth.signOut({scope:"local"});
      throw err;
    }
  }
  async function counterReserve(booking,proof) {
    let path = null;
    if (booking.dp) {
      if (!(proof instanceof File) || !["image/jpeg","image/png"].includes(proof.type) || proof.size > 5242880)
        throw new Error("Bukti harus JPG/PNG maksimal 5 MB.");
      path = crypto.randomUUID() + (proof.type === "image/png" ? ".png" : ".jpg");
      await value(client.storage.from("atlas-proofs").upload(path,proof,{upsert:false}));
    }
    return rpc("counter_reserve",{p_data:booking,p_proof:path});
  }
  async function reserve(booking,proof,challenge) {
    const body = new FormData();
    body.set("challenge",challenge);
    const {name,phone,member,vipRoom,date,start,duration,games,dp} = booking;
    body.set("booking",JSON.stringify({name,phone,member,vipRoom,date,start,duration,games,dp}));
    if (dp) {
      if (!(proof instanceof File)) throw new Error("Pilih bukti pembayaran.");
      body.set("proof",proof);
    }
    return value(client.functions.invoke("reserve",{body}));
  }
  async function bookings() {
    const rows = [];
    for (let i = 0;;i += 250) {
      const batch = await value(client.rpc("atlas_staff_bookings").range(i,i+249));
      rows.push(...batch);
      if (batch.length < 250) return rows;
    }
  }
  return {
    login, reserve, counterReserve, bookings,
    requestWhatsApp: body => value(client.functions.invoke("wa-request",{body})),
    decide: (code,accept,price) => rpc("wa_decide",{p_code:code,p_accept:accept,p_price:price}),
    logout: () => value(client.auth.signOut({scope:"local"})),
    role: () => rpc("role"),
    admins: () => rpc("staff_directory"),
    createAdmin: (name,email,password) => value(client.functions.invoke("create-admin",{
      body:{name,email,password}
    })),
    access: (email,active) => rpc("set_admin",{p_email:email,p_active:active}),
    catalog: () => rpc("catalog"),
    schedule: date => rpc("schedule",{p_date:date}),
    sheetDates: () => rpc("sheet_dates"),
    lookup: token => rpc("guest",{p_token:token}),
    cancel: token => rpc("guest",{p_token:token,p_cancel:true}),
    withdraw: token => rpc("withdraw",{p_token:token}),
    action: (code,action) => rpc("action",{p_code:code,p_action:action}),
    addGame: game => rpc("game",{p_id:null,p_data:game}),
    removeGame: id => rpc("game",{p_id:id,p_data:null}),
    proof: path => value(client.storage.from("atlas-proofs").download(path))
  };
}
