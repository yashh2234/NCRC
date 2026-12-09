<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A standard repair / strengthening chapter that can be ticked into a structural audit (NDT Report) */
class NdtChapter extends Model
{
    protected $fillable = ['key', 'group', 'title', 'body', 'sort'];

    public function toApi(): array
    {
        return ['id' => $this->id, 'key' => $this->key, 'group' => $this->group, 'title' => $this->title, 'body' => $this->body ?? '', 'sort' => $this->sort];
    }
}
